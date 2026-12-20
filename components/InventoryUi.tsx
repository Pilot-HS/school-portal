"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import type { InventoryItem } from "@/lib/inventory";

// Small pieces shared by all the Inventory pages.

export const INVENTORY_CSS = `
.inv-nav { display: flex; gap: 4px; overflow-x: auto; margin: 0 0 20px; border-bottom: 1px solid var(--border); -webkit-overflow-scrolling: touch; }
.inv-nav a { white-space: nowrap; padding: 10px 14px; font-size: 0.85rem; font-weight: 600; color: var(--muted); border-bottom: 2px solid transparent; text-decoration: none; margin-bottom: -1px; }
.inv-nav a:hover { color: var(--ink); }
.inv-nav a.active { color: var(--ink); border-bottom-color: var(--accent); }
.inv-title { font-size: 1.4rem; margin: 0 0 6px; }
.inv-sub { margin: 0 0 18px; font-size: 0.85rem; color: var(--muted); }
.inv-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin-bottom: 24px; }
.inv-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
.inv-grid-2 > * { min-width: 0; }
@media (max-width: 800px) { .inv-grid-2 { grid-template-columns: minmax(0, 1fr); } }
.inv-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 0 14px; }
.inv-toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; }
.inv-toolbar input, .inv-toolbar select { padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 16px; font-family: inherit; }
.inv-toolbar .inv-search { flex: 1; min-width: 200px; }
.inv-table-wrap { overflow-x: auto; }
.inv-table-wrap table.data-table td, .inv-table-wrap table.data-table th { white-space: nowrap; }
.inv-table-wrap table.data-table td.wrap { white-space: normal; min-width: 160px; }
.inv-thumb { width: 42px; height: 42px; border-radius: 8px; object-fit: cover; background: #eef1ee; display: flex; align-items: center; justify-content: center; color: var(--muted); flex-shrink: 0; }
.inv-item-cell { display: flex; align-items: center; gap: 10px; }
.inv-item-name { font-weight: 600; }
.inv-item-desc { font-size: 0.78rem; color: var(--muted); max-width: 260px; white-space: normal; }
.inv-actions { display: flex; gap: 6px; }
.inv-icon-btn { border: 1px solid var(--border); background: var(--surface); border-radius: 8px; padding: 6px 8px; cursor: pointer; color: var(--ink); display: inline-flex; align-items: center; gap: 4px; font-size: 0.78rem; font-family: inherit; }
.inv-icon-btn:hover { background: #f3f5f1; }
.inv-toolbar a.btn, a.inv-icon-btn { text-decoration: none; }
.inv-icon-btn.danger { color: #a13636; }
.inv-empty { padding: 26px 10px; text-align: center; color: var(--muted); font-size: 0.9rem; }
.inv-modal-back { position: fixed; left: 0; top: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.55); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px; }
.inv-modal { background: #fff; border-radius: 12px; width: 100%; max-width: 480px; max-height: 92vh; overflow-y: auto; padding: 20px; }
.inv-modal.wide { max-width: 620px; }
.inv-modal-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.inv-modal-head h2 { margin: 0; font-size: 1.1rem; }
.inv-textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.9rem; font-family: inherit; box-sizing: border-box; min-height: 70px; resize: vertical; }
.inv-hint { font-size: 0.78rem; color: var(--muted); margin: 4px 0 0; }
.inv-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.inv-chip { border: 1px solid var(--border); background: var(--surface); border-radius: 999px; padding: 6px 14px; font-size: 0.82rem; cursor: pointer; font-family: inherit; color: var(--ink); }
.inv-chip.active { background: var(--ink); color: #fff; border-color: var(--ink); }
.inv-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; }
.inv-flash { padding: 10px 14px; border-radius: 8px; font-size: 0.88rem; margin-bottom: 14px; }
.inv-flash.ok { background: #e4f0e8; color: #2f6b4f; }
.inv-flash.bad { background: #fbe7e7; color: #a13636; }
@media print {
  .inv-table-wrap { overflow: visible; }
  .inv-table-wrap table.data-table td, .inv-table-wrap table.data-table th { white-space: normal; font-size: 9pt; padding: 4px 6px; }
}
`;

const TABS: { href: string; label: string }[] = [
  { href: "/admin/inventory", label: "Dashboard" },
  { href: "/admin/inventory/items", label: "Items" },
  { href: "/admin/inventory/categories", label: "Categories" },
  { href: "/admin/inventory/stock", label: "Stock In / Out" },
  { href: "/admin/inventory/locations", label: "Rooms & Departments" },
  { href: "/admin/inventory/issues", label: "Issued Items" },
  { href: "/admin/inventory/reports", label: "Reports" },
];

// The row of links at the top of every Inventory page (also adds the page styles).
export function InventoryNav() {
  const pathname = (usePathname() || "").replace(/\/+$/, "");
  return (
    <>
      <style>{INVENTORY_CSS}</style>
      <nav className="inv-nav no-print">
        {TABS.map((t) => {
          const active = t.href === "/admin/inventory" ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <Link key={t.href} href={t.href} className={active ? "active" : ""}>
              {t.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export function InvModal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className="inv-modal-back no-print">
      <div className={wide ? "inv-modal wide" : "inv-modal"}>
        <div className="inv-modal-head">
          <h2>{title}</h2>
          <button type="button" className="inv-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function StatCard({ icon, tone, value, label, sub }: { icon: React.ReactNode; tone: "green" | "amber" | "blue" | "red"; value: string | number; label: string; sub?: string }) {
  return (
    <div className="icon-stat-card">
      <div className={`icon-badge icon-badge-${tone}`}>{icon}</div>
      <div className="icon-stat-num">{value}</div>
      <div className="icon-stat-label">{label}</div>
      {sub ? <div className="inv-hint" style={{ marginTop: 0 }}>{sub}</div> : null}
    </div>
  );
}

export function Flash({ message, error }: { message?: string; error?: string }) {
  if (error) return <div className="inv-flash bad no-print">{error}</div>;
  if (message) return <div className="inv-flash ok no-print">{message}</div>;
  return null;
}

// Finds the item whose name was typed or picked in an ItemPicker.
export function findItemByName(items: InventoryItem[], text: string): InventoryItem | null {
  const wanted = text.trim().toLowerCase();
  if (!wanted) return null;
  return items.find((i) => i.name.trim().toLowerCase() === wanted) || null;
}

// A box where you type a few letters of an item name and pick it from the list.
export function ItemPicker({
  id,
  label,
  items,
  value,
  onChange,
  showStock = "available",
}: {
  id: string;
  label: string;
  items: InventoryItem[];
  value: string;
  onChange: (text: string) => void;
  showStock?: "available" | "damaged" | "none";
}) {
  const selected = findItemByName(items, value);
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} list={`${id}-list`} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Start typing the item name" autoComplete="off" />
      <datalist id={`${id}-list`}>
        {items.map((i) => (
          <option key={i.id} value={i.name}>
            {`${i.category_name} · ${i.quantity} ${i.unit} available`}
          </option>
        ))}
      </datalist>
      {selected && showStock === "available" ? (
        <p className="inv-hint">Available in store: <strong>{selected.quantity}</strong> {selected.unit}</p>
      ) : null}
      {selected && showStock === "damaged" ? (
        <p className="inv-hint">Marked damaged: <strong>{selected.damaged_quantity}</strong> {selected.unit}</p>
      ) : null}
      {value.trim() !== "" && !selected ? <p className="inv-hint">Pick an item from the list that appears while you type.</p> : null}
    </div>
  );
}
