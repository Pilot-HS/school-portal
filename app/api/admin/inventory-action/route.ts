import { NextResponse } from "next/server";
import { requireAdmin, supabaseAdmin } from "@/lib/adminAuth";
import { logAudit } from "@/lib/audit";
import { LOCATION_KINDS, toNonNegativeInt, toPositiveInt } from "@/lib/inventory";
import { cleanText, validDate } from "@/lib/inventoryServer";

type Fail = { error: string; status: number };
const fail = (error: string, status = 400): Fail => ({ error, status });
const isFail = (value: any): value is Fail => !!value && typeof value.error === "string";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function getItem(id: unknown): Promise<any | null> {
  if (typeof id !== "string" || id === "") return null;
  const { data } = await supabaseAdmin.from("inventory_items").select("*").eq("id", id).maybeSingle();
  return data || null;
}

// Changes an item's counts only if nobody else changed them since they were read,
// so two people working at the same time can never overwrite each other's change.
async function changeItem(item: any, changes: Record<string, number>): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("inventory_items")
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq("id", item.id)
    .eq("quantity", item.quantity)
    .eq("damaged_quantity", item.damaged_quantity)
    .select("id");
  return !error && !!data && data.length === 1;
}

async function putBack(item: any) {
  await supabaseAdmin
    .from("inventory_items")
    .update({ quantity: item.quantity, damaged_quantity: item.damaged_quantity })
    .eq("id", item.id);
}

async function record(userId: string, row: Record<string, any>): Promise<boolean> {
  const { error } = await supabaseAdmin.from("inventory_transactions").insert({ ...row, created_by: userId });
  return !error;
}

const CHANGED = "The stock changed while you were saving. Please check the numbers and try again.";

async function stockIn(userId: string, body: any): Promise<any> {
  const item = await getItem(body.item_id);
  if (!item) return fail("Choose an item from the list");
  const qty = toPositiveInt(body.quantity);
  if (!qty) return fail("Quantity must be a whole number of 1 or more");
  const price = Number(body.unit_price);
  const hasPrice = Number.isFinite(price) && price > 0;

  const after = item.quantity + qty;
  const changes: Record<string, number> = { quantity: after };
  if (hasPrice) changes.price = price;
  if (!(await changeItem(item, changes))) return fail(CHANGED, 409);

  const ok = await record(userId, {
    item_id: item.id,
    type: "stock_in",
    quantity: qty,
    unit_price: hasPrice ? price : null,
    party: cleanText(body.party, 80),
    note: cleanText(body.note, 300),
    balance_after: after,
  });
  if (!ok) {
    await putBack(item);
    return fail("Could not save the stock record. Nothing was changed.");
  }
  await logAudit(userId, "inventory", `Stock in: ${qty} x ${item.name}`);
  return { success: true, message: `${qty} ${item.unit} of ${item.name} added. Available now: ${after}.` };
}

async function stockOut(userId: string, body: any): Promise<any> {
  const item = await getItem(body.item_id);
  if (!item) return fail("Choose an item from the list");
  const qty = toPositiveInt(body.quantity);
  if (!qty) return fail("Quantity must be a whole number of 1 or more");
  if (qty > item.quantity) return fail(`Only ${item.quantity} ${item.unit} of ${item.name} are available in stock.`);

  const after = item.quantity - qty;
  if (!(await changeItem(item, { quantity: after }))) return fail(CHANGED, 409);

  const ok = await record(userId, {
    item_id: item.id,
    type: "stock_out",
    quantity: qty,
    party: cleanText(body.party, 80),
    note: cleanText(body.note, 300),
    balance_after: after,
  });
  if (!ok) {
    await putBack(item);
    return fail("Could not save the stock record. Nothing was changed.");
  }
  await logAudit(userId, "inventory", `Stock out: ${qty} x ${item.name}`);
  return { success: true, message: `${qty} ${item.unit} of ${item.name} taken out. Available now: ${after}.` };
}

async function allocate(userId: string, body: any): Promise<any> {
  const item = await getItem(body.item_id);
  if (!item) return fail("Choose an item from the list");
  const qty = toPositiveInt(body.quantity);
  if (!qty) return fail("Quantity must be a whole number of 1 or more");
  if (qty > item.quantity) return fail(`Only ${item.quantity} ${item.unit} of ${item.name} are available in the store.`);
  const { data: location } = await supabaseAdmin.from("inventory_locations").select("id, name").eq("id", body.location_id).maybeSingle();
  if (!location) return fail("Choose a room or department");

  const after = item.quantity - qty;
  if (!(await changeItem(item, { quantity: after }))) return fail(CHANGED, 409);

  const { data: existing } = await supabaseAdmin
    .from("inventory_allocations")
    .select("id, quantity")
    .eq("item_id", item.id)
    .eq("location_id", location.id)
    .maybeSingle();
  let saved = false;
  if (existing) {
    const { data, error } = await supabaseAdmin
      .from("inventory_allocations")
      .update({ quantity: existing.quantity + qty })
      .eq("id", existing.id)
      .eq("quantity", existing.quantity)
      .select("id");
    saved = !error && !!data && data.length === 1;
  } else {
    const { error } = await supabaseAdmin.from("inventory_allocations").insert({ item_id: item.id, location_id: location.id, quantity: qty });
    saved = !error;
  }
  if (!saved) {
    await putBack(item);
    return fail(CHANGED, 409);
  }

  await record(userId, {
    item_id: item.id,
    type: "allocate",
    quantity: qty,
    party: location.name,
    location_id: location.id,
    note: cleanText(body.note, 300),
    balance_after: after,
  });
  await logAudit(userId, "inventory", `Allocated ${qty} x ${item.name} to ${location.name}`);
  return { success: true, message: `${qty} ${item.unit} of ${item.name} placed in ${location.name}.` };
}

async function deallocate(userId: string, body: any): Promise<any> {
  const item = await getItem(body.item_id);
  if (!item) return fail("Choose an item from the list");
  const qty = toPositiveInt(body.quantity);
  if (!qty) return fail("Quantity must be a whole number of 1 or more");
  const { data: location } = await supabaseAdmin.from("inventory_locations").select("id, name").eq("id", body.location_id).maybeSingle();
  if (!location) return fail("Choose a room or department");
  const { data: allocation } = await supabaseAdmin
    .from("inventory_allocations")
    .select("id, quantity")
    .eq("item_id", item.id)
    .eq("location_id", location.id)
    .maybeSingle();
  if (!allocation || allocation.quantity < qty) {
    return fail(`${location.name} only has ${allocation ? allocation.quantity : 0} of ${item.name}.`);
  }

  const left = allocation.quantity - qty;
  const { data: updated, error: allocError } = await supabaseAdmin
    .from("inventory_allocations")
    .update({ quantity: left })
    .eq("id", allocation.id)
    .eq("quantity", allocation.quantity)
    .select("id");
  if (allocError || !updated || updated.length !== 1) return fail(CHANGED, 409);

  const after = item.quantity + qty;
  if (!(await changeItem(item, { quantity: after }))) {
    await supabaseAdmin.from("inventory_allocations").update({ quantity: allocation.quantity }).eq("id", allocation.id);
    return fail(CHANGED, 409);
  }

  await record(userId, {
    item_id: item.id,
    type: "deallocate",
    quantity: qty,
    party: location.name,
    location_id: location.id,
    note: cleanText(body.note, 300),
    balance_after: after,
  });
  await logAudit(userId, "inventory", `Returned ${qty} x ${item.name} from ${location.name} to the store`);
  return { success: true, message: `${qty} ${item.unit} of ${item.name} returned to the store from ${location.name}.` };
}

async function issueItem(userId: string, body: any): Promise<any> {
  const item = await getItem(body.item_id);
  if (!item) return fail("Choose an item from the list");
  const qty = toPositiveInt(body.quantity);
  if (!qty) return fail("Quantity must be a whole number of 1 or more");
  if (qty > item.quantity) return fail(`Only ${item.quantity} ${item.unit} of ${item.name} are available in the store.`);

  let teacherId: string | null = null;
  let issuedTo = cleanText(body.issued_to, 80);
  if (typeof body.teacher_id === "string" && body.teacher_id) {
    const { data: teacher } = await supabaseAdmin.from("teachers").select("id, full_name").eq("id", body.teacher_id).maybeSingle();
    if (!teacher) return fail("Teacher not found");
    teacherId = teacher.id;
    if (!issuedTo) issuedTo = teacher.full_name;
  }
  if (!issuedTo) return fail("Enter who is receiving the item");

  const after = item.quantity - qty;
  if (!(await changeItem(item, { quantity: after }))) return fail(CHANGED, 409);

  const { error } = await supabaseAdmin.from("inventory_issues").insert({
    item_id: item.id,
    quantity: qty,
    issued_to: issuedTo,
    teacher_id: teacherId,
    department: cleanText(body.department, 80),
    issued_date: validDate(body.issued_date) || today(),
    due_date: validDate(body.due_date),
    note: cleanText(body.note, 300),
    issued_by: userId,
  });
  if (error) {
    await putBack(item);
    return fail("Could not save the issue record. Nothing was changed.");
  }

  await record(userId, {
    item_id: item.id,
    type: "issue",
    quantity: qty,
    party: issuedTo,
    note: cleanText(body.note, 300),
    balance_after: after,
  });
  await logAudit(userId, "inventory", `Issued ${qty} x ${item.name} to ${issuedTo}`);
  return { success: true, message: `${qty} ${item.unit} of ${item.name} issued to ${issuedTo}.` };
}

async function returnIssue(userId: string, body: any): Promise<any> {
  const { data: issue } = await supabaseAdmin.from("inventory_issues").select("*").eq("id", body.issue_id).maybeSingle();
  if (!issue) return fail("Issue record not found");
  const item = await getItem(issue.item_id);
  if (!item) return fail("The item of this issue no longer exists");

  const outstanding = issue.quantity - issue.returned_quantity;
  const qty = toPositiveInt(body.quantity);
  if (!qty) return fail("Quantity must be a whole number of 1 or more");
  if (qty > outstanding) return fail(`Only ${outstanding} ${item.unit} are still out with ${issue.issued_to}.`);

  let damaged = 0;
  if (body.damaged !== undefined && body.damaged !== null && String(body.damaged).trim() !== "") {
    const d = toNonNegativeInt(body.damaged);
    if (d === null || d > qty) return fail("Damaged quantity cannot be more than the quantity returned");
    damaged = d;
  }

  const returnedTotal = issue.returned_quantity + qty;
  const { data: updated, error: issueError } = await supabaseAdmin
    .from("inventory_issues")
    .update({
      returned_quantity: returnedTotal,
      returned_date: validDate(body.returned_date) || today(),
      status: returnedTotal >= issue.quantity ? "returned" : "partial",
    })
    .eq("id", issue.id)
    .eq("returned_quantity", issue.returned_quantity)
    .select("id");
  if (issueError || !updated || updated.length !== 1) return fail(CHANGED, 409);

  const after = item.quantity + (qty - damaged);
  const changes: Record<string, number> = { quantity: after };
  if (damaged > 0) changes.damaged_quantity = item.damaged_quantity + damaged;
  if (!(await changeItem(item, changes))) {
    await supabaseAdmin
      .from("inventory_issues")
      .update({ returned_quantity: issue.returned_quantity, returned_date: issue.returned_date, status: issue.status })
      .eq("id", issue.id);
    return fail(CHANGED, 409);
  }

  await record(userId, {
    item_id: item.id,
    type: "return",
    quantity: qty,
    party: issue.issued_to,
    note: cleanText(body.note, 300),
    balance_after: after,
  });
  if (damaged > 0) {
    await record(userId, {
      item_id: item.id,
      type: "damaged",
      quantity: damaged,
      party: issue.issued_to,
      note: "Returned damaged",
      balance_after: after,
    });
  }
  await logAudit(userId, "inventory", `${issue.issued_to} returned ${qty} x ${item.name}`);
  return { success: true, message: `${qty} ${item.unit} of ${item.name} received back from ${issue.issued_to}.` };
}

async function markDamaged(userId: string, body: any): Promise<any> {
  const item = await getItem(body.item_id);
  if (!item) return fail("Choose an item from the list");
  const qty = toPositiveInt(body.quantity);
  if (!qty) return fail("Quantity must be a whole number of 1 or more");
  if (qty > item.quantity) return fail(`Only ${item.quantity} ${item.unit} of ${item.name} are available in the store.`);

  const after = item.quantity - qty;
  if (!(await changeItem(item, { quantity: after, damaged_quantity: item.damaged_quantity + qty }))) return fail(CHANGED, 409);

  const ok = await record(userId, {
    item_id: item.id,
    type: "damaged",
    quantity: qty,
    note: cleanText(body.note, 300),
    balance_after: after,
  });
  if (!ok) {
    await putBack(item);
    return fail("Could not save the record. Nothing was changed.");
  }
  await logAudit(userId, "inventory", `Marked ${qty} x ${item.name} as damaged`);
  return { success: true, message: `${qty} ${item.unit} of ${item.name} marked as damaged.` };
}

async function repair(userId: string, body: any): Promise<any> {
  const item = await getItem(body.item_id);
  if (!item) return fail("Choose an item from the list");
  const qty = toPositiveInt(body.quantity);
  if (!qty) return fail("Quantity must be a whole number of 1 or more");
  if (qty > item.damaged_quantity) return fail(`Only ${item.damaged_quantity} ${item.unit} of ${item.name} are marked damaged.`);

  const after = item.quantity + qty;
  if (!(await changeItem(item, { quantity: after, damaged_quantity: item.damaged_quantity - qty }))) return fail(CHANGED, 409);

  const ok = await record(userId, {
    item_id: item.id,
    type: "repair",
    quantity: qty,
    note: cleanText(body.note, 300),
    balance_after: after,
  });
  if (!ok) {
    await putBack(item);
    return fail("Could not save the record. Nothing was changed.");
  }
  await logAudit(userId, "inventory", `Repaired ${qty} x ${item.name}`);
  return { success: true, message: `${qty} ${item.unit} of ${item.name} are back in stock.` };
}

async function addCategory(userId: string, body: any): Promise<any> {
  const name = cleanText(body.name, 40);
  if (!name || name.length < 2) return fail("Category name is required (at least 2 letters)");
  const { data: all } = await supabaseAdmin.from("inventory_categories").select("id, name");
  if ((all || []).some((c: any) => String(c.name).trim().toLowerCase() === name.toLowerCase())) {
    return fail(`The category "${name}" already exists`);
  }
  const { error } = await supabaseAdmin.from("inventory_categories").insert({ name });
  if (error) return fail(error.message);
  await logAudit(userId, "inventory", `Added inventory category ${name}`);
  return { success: true, message: `Category "${name}" added.` };
}

async function renameCategory(userId: string, body: any): Promise<any> {
  const name = cleanText(body.name, 40);
  if (!name || name.length < 2) return fail("Category name is required (at least 2 letters)");
  const { data: all } = await supabaseAdmin.from("inventory_categories").select("id, name");
  const rows: any[] = all || [];
  if (!rows.some((c) => c.id === body.id)) return fail("Category not found", 404);
  if (rows.some((c) => c.id !== body.id && String(c.name).trim().toLowerCase() === name.toLowerCase())) {
    return fail(`The category "${name}" already exists`);
  }
  const { error } = await supabaseAdmin.from("inventory_categories").update({ name }).eq("id", body.id);
  if (error) return fail(error.message);
  await logAudit(userId, "inventory", `Renamed inventory category to ${name}`);
  return { success: true, message: "Category renamed." };
}

async function deleteCategory(userId: string, body: any): Promise<any> {
  const { data: category } = await supabaseAdmin.from("inventory_categories").select("id, name").eq("id", body.id).maybeSingle();
  if (!category) return fail("Category not found", 404);
  const { data: used } = await supabaseAdmin.from("inventory_items").select("id").eq("category_id", category.id).limit(1);
  if ((used || []).length > 0) return fail("Some items still use this category. Move them to another category first.");
  const { error } = await supabaseAdmin.from("inventory_categories").delete().eq("id", category.id);
  if (error) return fail(error.message);
  await logAudit(userId, "inventory", `Deleted inventory category ${category.name}`);
  return { success: true, message: `Category "${category.name}" deleted.` };
}

async function addLocation(userId: string, body: any): Promise<any> {
  const name = cleanText(body.name, 60);
  if (!name || name.length < 2) return fail("Name is required (at least 2 letters)");
  const kind = LOCATION_KINDS.some((k) => k.value === body.kind) ? body.kind : "other";
  const { data: all } = await supabaseAdmin.from("inventory_locations").select("id, name");
  if ((all || []).some((l: any) => String(l.name).trim().toLowerCase() === name.toLowerCase())) {
    return fail(`"${name}" already exists`);
  }
  const { error } = await supabaseAdmin.from("inventory_locations").insert({ name, kind });
  if (error) return fail(error.message);
  await logAudit(userId, "inventory", `Added inventory location ${name}`);
  return { success: true, message: `"${name}" added.` };
}

async function deleteLocation(userId: string, body: any): Promise<any> {
  const { data: location } = await supabaseAdmin.from("inventory_locations").select("id, name").eq("id", body.id).maybeSingle();
  if (!location) return fail("Not found", 404);
  const { data: stuff } = await supabaseAdmin.from("inventory_allocations").select("id").eq("location_id", location.id).gt("quantity", 0).limit(1);
  if ((stuff || []).length > 0) return fail("Items are still placed here. Return them to the store first.");
  const { error } = await supabaseAdmin.from("inventory_locations").delete().eq("id", location.id);
  if (error) return fail(error.message);
  await logAudit(userId, "inventory", `Deleted inventory location ${location.name}`);
  return { success: true, message: `"${location.name}" deleted.` };
}

const HANDLERS: Record<string, (userId: string, body: any) => Promise<any>> = {
  stock_in: stockIn,
  stock_out: stockOut,
  allocate,
  deallocate,
  issue: issueItem,
  return_issue: returnIssue,
  mark_damaged: markDamaged,
  repair,
  add_category: addCategory,
  rename_category: renameCategory,
  delete_category: deleteCategory,
  add_location: addLocation,
  delete_location: deleteLocation,
};

// All stock movements and the small lists (categories, rooms) of the Inventory module.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body.action !== "string") {
    return NextResponse.json({ error: "Action is required" }, { status: 400 });
  }
  const handler = HANDLERS[body.action];
  if (!handler) return NextResponse.json({ error: "Unknown action" }, { status: 400 });

  try {
    const result = await handler(auth.userId, body);
    if (isFail(result)) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Something went wrong" }, { status: 500 });
  }
}
