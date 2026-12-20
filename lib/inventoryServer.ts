import { supabaseAdmin } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import type { InventoryItem } from "@/lib/inventory";

// Server side helpers shared by the inventory API routes.
export const INVENTORY_BUCKET = "admission-documents";

export function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim().slice(0, maxLength);
  return t === "" ? null : t;
}

export function validDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return isNaN(d.getTime()) ? null : value;
}

// Every item with its counts (available, allocated to rooms, out on issue, damaged) and a picture link.
export async function loadItems(): Promise<InventoryItem[]> {
  const [items, categories, allocations, issues] = await Promise.all([
    fetchAllRows((from, to) => supabaseAdmin.from("inventory_items").select("*").order("name").range(from, to)),
    fetchAllRows((from, to) => supabaseAdmin.from("inventory_categories").select("id, name").order("id").range(from, to)),
    fetchAllRows((from, to) => supabaseAdmin.from("inventory_allocations").select("item_id, quantity").order("id").range(from, to)),
    fetchAllRows((from, to) =>
      supabaseAdmin.from("inventory_issues").select("item_id, quantity, returned_quantity").neq("status", "returned").order("id").range(from, to)
    ),
  ]);

  const categoryName = new Map<string, string>();
  for (const c of categories) categoryName.set(c.id, c.name);

  const allocated = new Map<string, number>();
  for (const a of allocations) allocated.set(a.item_id, (allocated.get(a.item_id) || 0) + Number(a.quantity || 0));

  const issued = new Map<string, number>();
  for (const i of issues) {
    const outstanding = Number(i.quantity || 0) - Number(i.returned_quantity || 0);
    if (outstanding > 0) issued.set(i.item_id, (issued.get(i.item_id) || 0) + outstanding);
  }

  const urlByPath = new Map<string, string>();
  const paths: string[] = items.filter((i: any) => i.image_path).map((i: any) => i.image_path as string);
  if (paths.length > 0) {
    const { data: signed } = await supabaseAdmin.storage.from(INVENTORY_BUCKET).createSignedUrls(paths, 3600);
    for (const s of signed || []) {
      if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
    }
  }

  return items.map((i: any): InventoryItem => {
    const quantity = Number(i.quantity || 0);
    const damaged = Number(i.damaged_quantity || 0);
    const allocatedQty = allocated.get(i.id) || 0;
    const issuedQty = issued.get(i.id) || 0;
    const low = Number(i.low_stock_level || 0);
    return {
      id: i.id,
      name: i.name,
      category_id: i.category_id || null,
      category_name: (i.category_id && categoryName.get(i.category_id)) || "Uncategorised",
      description: i.description || null,
      price: Number(i.price || 0),
      unit: i.unit || "pcs",
      quantity,
      damaged_quantity: damaged,
      low_stock_level: low,
      image_path: i.image_path || null,
      image_url: (i.image_path && urlByPath.get(i.image_path)) || "",
      is_active: i.is_active !== false,
      created_at: i.created_at,
      allocated_qty: allocatedQty,
      issued_qty: issuedQty,
      total_qty: quantity + damaged + allocatedQty + issuedQty,
      is_low: i.is_active !== false && quantity <= low,
    };
  });
}
