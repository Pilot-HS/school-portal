import { NextResponse } from "next/server";
import { requireAdmin, supabaseAdmin } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { loadItems } from "@/lib/inventoryServer";

// Reads inventory information. The page says which parts it needs, for example { sets: ["items", "locations"] }.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => ({}));
  const sets: string[] = Array.isArray(body.sets) ? body.sets : [];
  const wants = (name: string) => sets.includes(name);

  try {
    const items = await loadItems();
    const itemById = new Map<string, any>();
    for (const i of items) itemById.set(i.id, i);

    const out: Record<string, any> = {};
    if (wants("items")) out.items = items;

    const needLocations = wants("locations") || wants("allocations") || wants("transactions");
    const locations = needLocations
      ? await fetchAllRows((from, to) => supabaseAdmin.from("inventory_locations").select("*").order("name").range(from, to))
      : [];
    const locationById = new Map<string, any>();
    for (const l of locations) locationById.set(l.id, l);

    const needAllocations = wants("allocations") || wants("locations");
    const allocationRows = needAllocations
      ? await fetchAllRows((from, to) =>
          supabaseAdmin.from("inventory_allocations").select("id, item_id, location_id, quantity").gt("quantity", 0).order("id").range(from, to)
        )
      : [];

    if (wants("allocations")) {
      out.allocations = allocationRows
        .map((a: any) => {
          const item = itemById.get(a.item_id);
          const location = locationById.get(a.location_id);
          return {
            id: a.id,
            item_id: a.item_id,
            item_name: item ? item.name : "(deleted item)",
            category_name: item ? item.category_name : "",
            unit: item ? item.unit : "",
            price: item ? item.price : 0,
            location_id: a.location_id,
            location_name: location ? location.name : "(deleted location)",
            location_kind: location ? location.kind : "other",
            quantity: Number(a.quantity || 0),
          };
        })
        .sort((x: any, y: any) => x.location_name.localeCompare(y.location_name) || x.item_name.localeCompare(y.item_name));
    }

    if (wants("locations")) {
      const totals = new Map<string, { units: number; kinds: number }>();
      for (const a of allocationRows) {
        const t = totals.get(a.location_id) || { units: 0, kinds: 0 };
        t.units += Number(a.quantity || 0);
        t.kinds += 1;
        totals.set(a.location_id, t);
      }
      out.locations = locations.map((l: any) => ({
        id: l.id,
        name: l.name,
        kind: l.kind,
        total_units: (totals.get(l.id) || { units: 0 }).units,
        item_kinds: (totals.get(l.id) || { kinds: 0 }).kinds,
      }));
    }

    if (wants("categories")) {
      const categories = await fetchAllRows((from, to) =>
        supabaseAdmin.from("inventory_categories").select("*").order("name").range(from, to)
      );
      out.categories = categories.map((c: any) => ({
        id: c.id,
        name: c.name,
        item_count: items.filter((i) => i.category_id === c.id).length,
      }));
    }

    if (wants("people")) {
      const { data: teachers } = await supabaseAdmin.from("teachers").select("id, full_name").order("full_name");
      out.people = (teachers || []).filter((t: any) => t.full_name);
    }

    if (wants("issues")) {
      const issues = await fetchAllRows((from, to) =>
        supabaseAdmin.from("inventory_issues").select("*").order("created_at", { ascending: false }).order("id").range(from, to)
      );
      out.issues = issues.map((r: any) => {
        const item = itemById.get(r.item_id);
        const returned = Number(r.returned_quantity || 0);
        return {
          id: r.id,
          item_id: r.item_id,
          item_name: item ? item.name : "(deleted item)",
          unit: item ? item.unit : "",
          quantity: Number(r.quantity || 0),
          returned_quantity: returned,
          outstanding: Number(r.quantity || 0) - returned,
          issued_to: r.issued_to,
          department: r.department || "",
          issued_date: r.issued_date,
          due_date: r.due_date,
          returned_date: r.returned_date,
          status: r.status,
          note: r.note || "",
        };
      });
    }

    if (wants("transactions")) {
      const limit = Number(body.limit);
      const build = (from: number, to: number) => {
        let q = supabaseAdmin
          .from("inventory_transactions")
          .select("*")
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to);
        if (typeof body.from === "string" && body.from) q = q.gte("created_at", body.from);
        if (typeof body.to === "string" && body.to) q = q.lt("created_at", body.to);
        if (typeof body.type === "string" && body.type) q = q.eq("type", body.type);
        if (typeof body.item_id === "string" && body.item_id) q = q.eq("item_id", body.item_id);
        return q;
      };
      const rows = Number.isFinite(limit) && limit > 0
        ? ((await build(0, Math.min(limit, 1000) - 1)).data || [])
        : await fetchAllRows(build);
      out.transactions = rows.map((t: any) => {
        const item = itemById.get(t.item_id);
        const location = t.location_id ? locationById.get(t.location_id) : null;
        return {
          id: t.id,
          created_at: t.created_at,
          type: t.type,
          quantity: Number(t.quantity || 0),
          unit_price: t.unit_price === null || t.unit_price === undefined ? null : Number(t.unit_price),
          party: t.party || "",
          note: t.note || "",
          balance_after: t.balance_after,
          item_id: t.item_id,
          item_name: item ? item.name : "(deleted item)",
          category_name: item ? item.category_name : "",
          unit: item ? item.unit : "",
          location_name: location ? location.name : "",
        };
      });
    }

    return NextResponse.json(out);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Could not load the inventory" }, { status: 500 });
  }
}
