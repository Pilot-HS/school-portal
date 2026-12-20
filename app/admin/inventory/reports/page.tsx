"use client";

import { useMemo, useState } from "react";
import { FileSpreadsheet, Printer } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import PrintHeader from "@/components/PrintHeader";
import { useSchool } from "@/components/SchoolProvider";
import { useAdmin } from "@/lib/useAdmin";
import { useInventory } from "@/lib/inventoryClient";
import { downloadXlsx } from "@/lib/xlsx";
import type { SheetCell } from "@/lib/xlsx";
import { Flash, InventoryNav } from "@/components/InventoryUi";
import { formatDate, formatDateTime, locationKindLabel, todayISO, txnLabel } from "@/lib/inventory";
import type { InventoryItem } from "@/lib/inventory";

type ReportKey = "inventory" | "rooms" | "history" | "low" | "issued";

const REPORTS: { key: ReportKey; label: string }[] = [
  { key: "inventory", label: "Complete inventory" },
  { key: "rooms", label: "Room-wise inventory" },
  { key: "history", label: "Stock in / out history" },
  { key: "low", label: "Low stock" },
  { key: "issued", label: "Items out with staff" },
];

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export default function InventoryReportsPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const school = useSchool();

  const [report, setReport] = useState<ReportKey>("inventory");
  const [placeId, setPlaceId] = useState("all");
  const [fromDate, setFromDate] = useState(daysAgoISO(30));
  const [toDate, setToDate] = useState(todayISO());

  const sets = useMemo(() => {
    const s = ["items"];
    if (report === "rooms") s.push("allocations", "locations");
    if (report === "history") s.push("transactions");
    if (report === "issued") s.push("issues");
    return s;
  }, [report]);

  const filters = useMemo(() => {
    const f: Record<string, unknown> = {};
    if (report === "history") {
      if (fromDate) f.from = new Date(`${fromDate}T00:00:00`).toISOString();
      if (toDate) {
        const end = new Date(`${toDate}T00:00:00`);
        end.setDate(end.getDate() + 1);
        f.to = end.toISOString();
      }
    }
    return f;
  }, [report, fromDate, toDate]);

  const { data, loading, error } = useInventory(sets, filters);

  const built = useMemo(() => {
    const items: InventoryItem[] = (data?.items || []).filter((i: InventoryItem) => i.is_active);
    let title = "";
    let subtitle = "";
    let columns: string[] = [];
    let rows: SheetCell[][] = [];

    if (report === "inventory") {
      title = "Complete Inventory List";
      columns = ["#", "Item", "Category", "Unit", "Price (Rs.)", "In store", "In rooms", "Issued", "Damaged", "Total units", "Total value (Rs.)"];
      const sorted = [...items].sort((a, b) => a.category_name.localeCompare(b.category_name) || a.name.localeCompare(b.name));
      let store = 0;
      let rooms = 0;
      let issued = 0;
      let damaged = 0;
      let units = 0;
      let value = 0;
      sorted.forEach((i, n) => {
        store += i.quantity;
        rooms += i.allocated_qty;
        issued += i.issued_qty;
        damaged += i.damaged_quantity;
        units += i.total_qty;
        value += i.price * i.total_qty;
        rows.push([n + 1, i.name, i.category_name, i.unit, i.price, i.quantity, i.allocated_qty, i.issued_qty, i.damaged_quantity, i.total_qty, i.price * i.total_qty]);
      });
      if (sorted.length > 0) rows.push(["", "TOTAL", "", "", "", store, rooms, issued, damaged, units, value]);
      subtitle = `${sorted.length} items`;
    } else if (report === "rooms") {
      title = "Room-wise Inventory";
      columns = ["#", "Room / department", "Type", "Item", "Category", "Quantity", "Unit"];
      const list: any[] = (data?.allocations || []).filter((a: any) => placeId === "all" || a.location_id === placeId);
      list.forEach((a, n) => rows.push([n + 1, a.location_name, locationKindLabel(a.location_kind), a.item_name, a.category_name, a.quantity, a.unit]));
      const place = (data?.locations || []).find((l: any) => l.id === placeId);
      subtitle = place ? place.name : "All rooms and departments";
    } else if (report === "history") {
      title = "Stock In / Out History";
      columns = ["Date", "Item", "Category", "What", "Qty", "In store after", "Person / place", "Note"];
      const list: any[] = data?.transactions || [];
      list.forEach((t) =>
        rows.push([formatDateTime(t.created_at), t.item_name, t.category_name, txnLabel(t.type), t.quantity, t.balance_after, t.party || t.location_name, t.note])
      );
      subtitle = `${formatDate(fromDate)} to ${formatDate(toDate)}`;
    } else if (report === "low") {
      title = "Low Stock Report";
      columns = ["#", "Item", "Category", "In store", "Alert level", "Short by", "Unit"];
      const low = items.filter((i) => i.is_low).sort((a, b) => a.quantity - b.quantity || a.name.localeCompare(b.name));
      low.forEach((i, n) => rows.push([n + 1, i.name, i.category_name, i.quantity, i.low_stock_level, Math.max(0, i.low_stock_level - i.quantity), i.unit]));
      subtitle = `${low.length} items at or below their alert level`;
    } else {
      title = "Items Out With Staff";
      columns = ["#", "Issued to", "Department", "Item", "Qty", "Returned", "Still out", "Issued on", "Return by", "Status"];
      const today = todayISO();
      const out: any[] = (data?.issues || []).filter((r: any) => r.outstanding > 0);
      out.forEach((r, n) =>
        rows.push([
          n + 1,
          r.issued_to,
          r.department,
          r.item_name,
          r.quantity,
          r.returned_quantity,
          r.outstanding,
          formatDate(r.issued_date),
          formatDate(r.due_date),
          r.due_date && r.due_date < today ? "Overdue" : r.returned_quantity > 0 ? "Partly returned" : "Out",
        ])
      );
      subtitle = `${out.length} records not returned yet`;
    }
    return { title, subtitle, columns, rows };
  }, [data, report, placeId, fromDate, toDate]);

  function exportExcel() {
    downloadXlsx(
      `inventory-${report}-${todayISO()}`,
      built.title,
      [school.name, `${built.title}${built.subtitle ? ` (${built.subtitle})` : ""}`, `Printed on ${formatDate(todayISO())}`],
      built.columns,
      built.rows
    );
  }

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  const locations: any[] = data?.locations || [];

  return (
    <AdminLayout active="inventory" fullName={fullName}>
      <h1 className="inv-title no-print">Inventory Management</h1>
      <p className="inv-sub no-print">Choose a report, then download it as Excel or save it as a PDF.</p>
      <InventoryNav />
      <Flash error={error} />

      <div className="inv-chips no-print">
        {REPORTS.map((r) => (
          <button key={r.key} type="button" className={report === r.key ? "inv-chip active" : "inv-chip"} onClick={() => setReport(r.key)}>
            {r.label}
          </button>
        ))}
      </div>

      <div className="portal-panel">
        <div className="inv-toolbar no-print">
          {report === "rooms" ? (
            <select value={placeId} onChange={(e) => setPlaceId(e.target.value)} aria-label="Room or department">
              <option value="all">All rooms and departments</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          ) : null}
          {report === "history" ? (
            <>
              <label style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                From <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
              </label>
              <label style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                To <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
              </label>
            </>
          ) : null}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn btn-outline" onClick={exportExcel} disabled={built.rows.length === 0}>
            <FileSpreadsheet size={16} style={{ verticalAlign: "-3px" }} /> Export Excel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()} disabled={built.rows.length === 0}>
            <Printer size={16} style={{ verticalAlign: "-3px" }} /> Export PDF
          </button>
        </div>

        <PrintHeader title={built.title.toUpperCase()} subtitle={`${built.subtitle} · Printed ${formatDate(todayISO())}`} />
        <h2 className="no-print" style={{ marginTop: 0 }}>
          {built.title} <span className="inv-hint" style={{ fontWeight: 400 }}>{built.subtitle}</span>
        </h2>

        {loading && !data ? (
          <div className="inv-empty">Loading&hellip;</div>
        ) : built.rows.length === 0 ? (
          <div className="inv-empty">Nothing to show for this report.</div>
        ) : (
          <div className="inv-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {built.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {built.rows.map((row, ri) => (
                  <tr key={ri} style={row[1] === "TOTAL" ? { fontWeight: 700 } : undefined}>
                    {row.map((cell, ci) => (
                      <td key={ci} className={ci === row.length - 1 && built.columns[ci] === "Note" ? "wrap" : undefined}>
                        {typeof cell === "number" ? cell.toLocaleString("en-US") : cell ?? ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
