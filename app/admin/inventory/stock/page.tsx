"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { useAdmin } from "@/lib/useAdmin";
import { inventoryApi, useInventory } from "@/lib/inventoryClient";
import { Flash, InventoryNav, ItemPicker, findItemByName } from "@/components/InventoryUi";
import { TXN_LABELS, formatDateTime, txnLabel, txnPill } from "@/lib/inventory";
import type { InventoryItem } from "@/lib/inventory";

type Mode = "stock_in" | "stock_out" | "mark_damaged" | "repair";

const MODES: { key: Mode; label: string; button: string; partyLabel: string }[] = [
  { key: "stock_in", label: "Stock In (new purchase)", button: "Add to stock", partyLabel: "Supplier / bought from" },
  { key: "stock_out", label: "Stock Out (used or given)", button: "Take out of stock", partyLabel: "Used by / given to" },
  { key: "mark_damaged", label: "Damaged", button: "Mark as damaged", partyLabel: "" },
  { key: "repair", label: "Repaired", button: "Put back in stock", partyLabel: "" },
];

// Movements that add to the store show +, the others show −
const PLUS_TYPES = ["stock_in", "return", "deallocate", "repair"];

export default function InventoryStockPage() {
  const { loading: authLoading, fullName } = useAdmin();

  const [histType, setHistType] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [histSearch, setHistSearch] = useState("");

  const filters = useMemo(() => {
    const f: Record<string, unknown> = {};
    if (fromDate) f.from = new Date(`${fromDate}T00:00:00`).toISOString();
    if (toDate) {
      const end = new Date(`${toDate}T00:00:00`);
      end.setDate(end.getDate() + 1);
      f.to = end.toISOString();
    }
    if (histType) f.type = histType;
    if (!fromDate && !toDate) f.limit = 300;
    return f;
  }, [fromDate, toDate, histType]);

  const { data, loading, error, reload } = useInventory(["items", "transactions"], filters);
  const items: InventoryItem[] = useMemo(() => data?.items || [], [data]);
  const transactions: any[] = data?.transactions || [];

  const [mode, setMode] = useState<Mode>("stock_in");
  const [itemText, setItemText] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [party, setParty] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(() => {
    const preset = new URLSearchParams(window.location.search).get("item");
    if (preset) setItemText(preset);
  }, []);

  const shownHistory = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter((t) => `${t.item_name} ${t.party} ${t.note} ${t.location_name}`.toLowerCase().includes(q));
  }, [transactions, histSearch]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setProblem("");
    const item = findItemByName(items, itemText);
    if (!item) {
      setProblem("Pick an item from the list that appears while you type.");
      return;
    }
    setBusy(true);
    const body: Record<string, unknown> = { action: mode, item_id: item.id, quantity, note };
    if (mode === "stock_in") {
      body.unit_price = price;
      body.party = party;
    }
    if (mode === "stock_out") body.party = party;
    const res = await inventoryApi("inventory-action", body);
    setBusy(false);
    if (!res.ok) {
      setProblem(res.data.error || "Something went wrong");
      return;
    }
    setMessage(res.data.message || "Saved.");
    setQuantity("");
    setPrice("");
    setParty("");
    setNote("");
    await reload();
  }

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  const current = MODES.find((m) => m.key === mode) || MODES[0];

  return (
    <AdminLayout active="inventory" fullName={fullName}>
      <h1 className="inv-title">Inventory Management</h1>
      <p className="inv-sub">Record what comes into the store and what goes out. Every movement is kept in the history below.</p>
      <InventoryNav />
      <Flash message={message} error={problem || error} />

      <div className="portal-panel">
        <div className="inv-tabs">
          {MODES.map((m) => (
            <button key={m.key} type="button" className={mode === m.key ? "inv-chip active" : "inv-chip"} onClick={() => { setMode(m.key); setProblem(""); setMessage(""); }}>
              {m.label}
            </button>
          ))}
        </div>
        <form onSubmit={submit}>
          <div className="inv-form-grid">
            <ItemPicker id="stock-item" label="Item" items={items} value={itemText} onChange={setItemText} showStock={mode === "repair" ? "damaged" : "available"} />
            <div className="form-field">
              <label htmlFor="stock-qty">Quantity</label>
              <input id="stock-qty" type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
            </div>
            {mode === "stock_in" ? (
              <div className="form-field">
                <label htmlFor="stock-price">Price per unit (Rs.)</label>
                <input id="stock-price" type="number" min="0" step="any" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Optional" />
                <p className="inv-hint">If you enter it, it becomes the item&apos;s price.</p>
              </div>
            ) : null}
            {current.partyLabel ? (
              <div className="form-field">
                <label htmlFor="stock-party">{current.partyLabel}</label>
                <input id="stock-party" value={party} onChange={(e) => setParty(e.target.value)} maxLength={80} />
              </div>
            ) : null}
            <div className="form-field">
              <label htmlFor="stock-note">Note (optional)</label>
              <input id="stock-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : current.button}
          </button>
        </form>
      </div>

      <div className="portal-panel" style={{ marginTop: 18 }}>
        <h2 style={{ marginTop: 0 }}>History</h2>
        <div className="inv-toolbar">
          <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
            <input
              type="search"
              value={histSearch}
              onChange={(e) => setHistSearch(e.target.value)}
              placeholder="Search item, person, note…"
              aria-label="Search history"
              style={{ width: "100%", boxSizing: "border-box", paddingLeft: 36 }}
            />
            <Search size={16} style={{ position: "absolute", left: 12, top: 13, color: "var(--muted)" }} />
          </div>
          <select value={histType} onChange={(e) => setHistType(e.target.value)} aria-label="Type">
            <option value="">All movements</option>
            {Object.keys(TXN_LABELS).map((k) => (
              <option key={k} value={k}>{TXN_LABELS[k]}</option>
            ))}
          </select>
          <label style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
            From <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
            To <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
        </div>
        {loading && !data ? (
          <div className="inv-empty">Loading&hellip;</div>
        ) : shownHistory.length === 0 ? (
          <div className="inv-empty">No movements found.</div>
        ) : (
          <div className="inv-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Item</th>
                  <th>What</th>
                  <th>Qty</th>
                  <th>In store after</th>
                  <th>Person / place</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {shownHistory.map((t) => (
                  <tr key={t.id}>
                    <td>{formatDateTime(t.created_at)}</td>
                    <td>{t.item_name}</td>
                    <td><span className={txnPill(t.type)}>{txnLabel(t.type)}</span></td>
                    <td>{PLUS_TYPES.includes(t.type) ? "+" : "−"}{t.quantity}</td>
                    <td>{t.balance_after === null || t.balance_after === undefined ? "" : t.balance_after}</td>
                    <td>{t.party || t.location_name}</td>
                    <td className="wrap">{t.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="inv-hint">
              {shownHistory.length} movements{!fromDate && !toDate ? " (latest 300 — choose dates to see more)" : ""}
            </p>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
