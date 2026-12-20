import { NextResponse } from "next/server";
import { requireAdmin, supabaseAdmin } from "@/lib/adminAuth";
import { uploadIfPresent } from "@/lib/admissionShared";
import { fetchAllRows } from "@/lib/fetchAll";
import { logAudit } from "@/lib/audit";
import { toNonNegativeInt } from "@/lib/inventory";
import { INVENTORY_BUCKET, cleanText } from "@/lib/inventoryServer";

function field(formData: FormData, key: string, maxLength: number): string | null {
  return cleanText(formData.get(key), maxLength);
}

async function removeImage(path: string | null | undefined) {
  if (!path) return;
  try {
    await supabaseAdmin.storage.from(INVENTORY_BUCKET).remove([path]);
  } catch {
    /* the picture is only a nice-to-have; ignore */
  }
}

// Adds, changes or deletes one inventory item (form data, because of the picture).
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const formData = await request.formData();
  const action = field(formData, "action", 20) || "save";
  const id = field(formData, "id", 60);

  if (action === "delete") {
    if (!id) return NextResponse.json({ error: "Item is required" }, { status: 400 });
    const { data: item } = await supabaseAdmin.from("inventory_items").select("id, name, image_path").eq("id", id).maybeSingle();
    if (!item) return NextResponse.json({ error: "Item not found" }, { status: 404 });

    const { data: allocations } = await supabaseAdmin.from("inventory_allocations").select("quantity").eq("item_id", id).gt("quantity", 0);
    if ((allocations || []).length > 0) {
      return NextResponse.json({ error: "This item is still placed in rooms. Return it to the store first." }, { status: 400 });
    }
    const { data: issues } = await supabaseAdmin.from("inventory_issues").select("id").eq("item_id", id).neq("status", "returned");
    if ((issues || []).length > 0) {
      return NextResponse.json({ error: "This item is still issued to someone. Record its return first." }, { status: 400 });
    }

    const { error } = await supabaseAdmin.from("inventory_items").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await removeImage(item.image_path);
    await logAudit(auth.userId, "inventory", `Deleted inventory item ${item.name}`);
    return NextResponse.json({ success: true });
  }

  const name = field(formData, "name", 80);
  if (!name || name.length < 2) {
    return NextResponse.json({ error: "Item name is required (at least 2 letters)" }, { status: 400 });
  }

  const category_id = field(formData, "category_id", 60);
  if (category_id) {
    const { data: category } = await supabaseAdmin.from("inventory_categories").select("id").eq("id", category_id).maybeSingle();
    if (!category) return NextResponse.json({ error: "Choose a valid category" }, { status: 400 });
  }

  const priceText = field(formData, "price", 20) || "0";
  const price = Number(priceText);
  if (!Number.isFinite(price) || price < 0) {
    return NextResponse.json({ error: "Price must be a number (0 or more)" }, { status: 400 });
  }

  const lowStock = toNonNegativeInt(field(formData, "low_stock_level", 10) || "5");
  if (lowStock === null) {
    return NextResponse.json({ error: "Low stock level must be a whole number (0 or more)" }, { status: 400 });
  }

  const unit = field(formData, "unit", 20) || "pcs";
  const description = field(formData, "description", 500);

  const existing = await fetchAllRows((from, to) =>
    supabaseAdmin.from("inventory_items").select("id, name").order("id").range(from, to)
  );
  const duplicate = existing.find((r: any) => r.id !== id && String(r.name).trim().toLowerCase() === name.toLowerCase());
  if (duplicate) {
    return NextResponse.json({ error: `An item called "${duplicate.name}" already exists. Use Stock In to add more of it.` }, { status: 400 });
  }

  const picture = formData.get("image");
  let newImagePath: string | null = null;
  if (picture && typeof picture !== "string" && picture.size > 0) {
    if (!picture.type.startsWith("image/")) {
      return NextResponse.json({ error: "The picture must be a JPG or PNG image" }, { status: 400 });
    }
    if (picture.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "The picture is too large (maximum 5 MB)" }, { status: 400 });
    }
    newImagePath = await uploadIfPresent(formData, "image");
    if (!newImagePath) {
      return NextResponse.json({ error: "The picture could not be uploaded. Please try again." }, { status: 400 });
    }
  }

  if (!id) {
    const openingText = field(formData, "quantity", 10) || "0";
    const opening = toNonNegativeInt(openingText);
    if (opening === null) {
      await removeImage(newImagePath);
      return NextResponse.json({ error: "Opening quantity must be a whole number (0 or more)" }, { status: 400 });
    }

    const { data: created, error } = await supabaseAdmin
      .from("inventory_items")
      .insert({
        name,
        category_id,
        description,
        price,
        unit,
        quantity: opening,
        low_stock_level: lowStock,
        image_path: newImagePath,
      })
      .select("id")
      .single();
    if (error || !created) {
      await removeImage(newImagePath);
      return NextResponse.json({ error: error?.message || "Could not add the item" }, { status: 400 });
    }

    if (opening > 0) {
      await supabaseAdmin.from("inventory_transactions").insert({
        item_id: created.id,
        type: "stock_in",
        quantity: opening,
        unit_price: price > 0 ? price : null,
        party: "Opening stock",
        balance_after: opening,
        created_by: auth.userId,
      });
    }
    await logAudit(auth.userId, "inventory", `Added inventory item ${name}`);
    return NextResponse.json({ success: true, id: created.id });
  }

  const { data: current } = await supabaseAdmin.from("inventory_items").select("id, image_path").eq("id", id).maybeSingle();
  if (!current) {
    await removeImage(newImagePath);
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  const updates: Record<string, any> = {
    name,
    category_id,
    description,
    price,
    unit,
    low_stock_level: lowStock,
    updated_at: new Date().toISOString(),
  };
  const removePicture = field(formData, "remove_image", 5) === "1";
  if (newImagePath) updates.image_path = newImagePath;
  else if (removePicture) updates.image_path = null;

  const { error } = await supabaseAdmin.from("inventory_items").update(updates).eq("id", id);
  if (error) {
    await removeImage(newImagePath);
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (newImagePath || removePicture) await removeImage(current.image_path);
  await logAudit(auth.userId, "inventory", `Updated inventory item ${name}`);
  return NextResponse.json({ success: true, id });
}
