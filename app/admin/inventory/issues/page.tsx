"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { useAdmin } from "@/lib/useAdmin";
import { inventoryApi, useInventory } from "@/lib/inventoryClient";
import { Flash, InvModal, InventoryNav, ItemPicker, findItemByName } from "@/components/InventoryUi";
import { formatDate, todayISO } from "@/lib/inventory";
import type { InventoryItem } from "@/lib/inventory";

const OTHER = "__other";

export default function InventoryIssuesPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const { data, loading, error, reload } = useInventory(["items", "issues", "people"]);

  const items: InventoryItem[] = useMemo(() => data?.items || [], [data]);
  const issues: any[] = data?.issues || [];
  const people: any[] = data?.people || [];

  const [itemText, setItemText] = useState("");
  const [quantity, setQuantity] = useState("");
  const [who, setWho] = useState("");
  const [otherName, setOtherName] = useState("");
  const [department, setDepartment] = useState("");
  const [issuedDate, setIssuedDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");

  const [show, setShow] = useState<"out" | "returned" | "all">("out");
  const [search, setSearch] = useState("");

  const [returning, setReturning] = useState<any>(null);
  const [retQty, setRetQty] = useState("");
  const [retDamaged, setRetDamaged] = useState("0");
  const [retDate, setRetDate] = useState(todayISO());
  const [retNote, setRetNote] = useState("");

  async function run(body: any): Promise<boolean> {
    setBusy(true);
    setMessage("");
    setProblem("");
    const res = await inventoryApi("inventory-action", body);
    setBusy(false);
    if (!res.ok) {
      setProblem(res.data.error || "Something went wrong");
      return false;
    }
    setMessage(res.data.message || "Saved.");
    await reload();
    return true;
  }

  async function issue(e: React.FormEvent) {
    e.preventDefault();
    const item = findItemByName(items, itemText);
    if (!item) {
      setProblem("Pick an item from the list that appears while you type.");
      return;
    }
    if (!who) {
      setProblem("Choose who is receiving the item.");
      return;
    }
    const body: Record<string, unknown> = {
      action: "issue",
      item_id: item.id,
      quantity,
      department,
      issued_date: issuedDate,
      due_date: dueDate,
      note,
    };
    if (who === OTHER) body.issued_to = otherName;
    else body.teacher_id = who;
    if (await run(body)) {
      setItemText("");
      setQuantity("");
      setDepartment("");
      setDueDate("");
      setNote("");
      setOtherName("");
    }
  }

  async function receive(e: React.FormEvent) {
    e.preventDefault();
    if (!returning) return;
    if (await run({ action: "return_issue", issue_id: returning.id, quantity: retQty, damaged: retDamaged, returned_date: retDate, note: retNote })) {
      setReturning(null);
    }
  }

  const today = todayISO();
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.filter((r) => {
      if (show === "out" && r.outstanding <= 0) return false;
      if (show === "returned" && r.outstanding > 0) return false;
      if (q && !`${r.issued_to} ${r.item_name} ${r.department}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [issues, show, search]);

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="inventory" fullName={fullName}>
      <h1 className="inv-title">Inventory Management</h1>
      <p className="inv-sub">Give items to teachers and staff, and record them when they come back.</p>
      <InventoryNav />
      <Flash message={message} error={problem || error} />

      <div className="portal-panel">
        <h2 style={{ marginTop: 0 }}>Issue an item</h2>
        <form onSubmit={issue}>
          <div className="inv-form-grid">
            <ItemPicker id="iss-item" label="Item (from the store)" items={items} value={itemText} onChange={setItemText} />
            <div className="form-field">
              <label htmlFor="iss-qty">Quantity</label>
              <input id="iss-qty" type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
            </div>
            <div className="form-field">
              <label htmlFor="iss-who">Receiving person</label>
              <select id="iss-who" value={who} onChange={(e) => setWho(e.target.value)} required>
                <option value="">Choose…</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name} (teacher)</option>
                ))}
                <option value={OTHER}>Other staff member…</option>
              </select>
            </div>
            {who === OTHER ? (
              <div className="form-field">
                <label htmlFor="iss-other">Staff member&apos;s name</label>
                <input id="iss-other" value={otherName} onChange={(e) => setOtherName(e.target.value)} maxLength={80} required />
              </div>
            ) : null}
            <div className="form-field">
              <label htmlFor="iss-dept">Department (optional)</label>
              <input id="iss-dept" value={department} onChange={(e) => setDepartment(e.target.value)} maxLength={80} placeholder="For example: Science" />
            </div>
            <div className="form-field">
              <label htmlFor="iss-date">Issue date</label>
              <input id="iss-date" type="date" value={issuedDate} onChange={(e) => setIssuedDate(e.target.value)} required />
            </div>
            <div className="form-field">
              <label htmlFor="iss-due">Return by (optional)</label>
              <input id="iss-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="iss-note">Note (optional)</label>
            <input id="iss-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>Issue item</button>
        </form>
      </div>

      <div className="portal-panel" style={{ marginTop: 18 }}>
        <h2 style={{ marginTop: 0 }}>Issued items</h2>
        <div className="inv-chips">
          <button type="button" className={show === "out" ? "inv-chip active" : "inv-chip"} onClick={() => setShow("out")}>Not returned yet</button>
          <button type="button" className={show === "returned" ? "inv-chip active" : "inv-chip"} onClick={() => setShow("returned")}>Returned</button>
          <button type="button" className={show === "all" ? "inv-chip active" : "inv-chip"} onClick={() => setShow("all")}>All</button>
        </div>
        <div className="inv-toolbar">
          <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search person, item or department…"
              aria-label="Search issued items"
              style={{ width: "100%", boxSizing: "border-box", paddingLeft: 36 }}
            />
            <Search size={16} style={{ position: "absolute", left: 12, top: 13, color: "var(--muted)" }} />
          </div>
        </div>
        {loading && !data ? (
          <div className="inv-empty">Loading&hellip;</div>
        ) : shown.length === 0 ? (
          <div className="inv-empty">{show === "out" ? "Nothing is out with anyone right now." : "No records found."}</div>
        ) : (
          <div className="inv-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Issued to</th>
                  <th>Department</th>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Returned</th>
                  <th>Still out</th>
                  <th>Issued on</th>
                  <th>Return by</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const overdue = r.outstanding > 0 && r.due_date && r.due_date < today;
                  return (
                    <tr key={r.id}>
                      <td>{r.issued_to}</td>
                      <td>{r.department}</td>
                      <td>{r.item_name}</td>
                      <td>{r.quantity}</td>
                      <td>{r.returned_quantity}</td>
                      <td>{r.outstanding}</td>
                      <td>{formatDate(r.issued_date)}</td>
                      <td>{formatDate(r.due_date)}</td>
                      <td>
                        {r.outstanding <= 0 ? (
                          <span className="pill pill-green">Returned</span>
                        ) : overdue ? (
                          <span className="pill pill-red">Overdue</span>
                        ) : r.returned_quantity > 0 ? (
                          <span className="pill pill-amber">Partly returned</span>
                        ) : (
                          <span className="pill pill-amber">Out</span>
                        )}
                      </td>
                      <td>
                        {r.outstanding > 0 ? (
                          <button
                            type="button"
                            className="inv-icon-btn"
                            onClick={() => { setReturning(r); setRetQty(String(r.outstanding)); setRetDamaged("0"); setRetDate(todayISO()); setRetNote(""); setProblem(""); }}
                          >
                            Record return
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {returning ? (
        <InvModal title="Record return" onClose={() => setReturning(null)}>
          <form onSubmit={receive}>
            <p style={{ marginTop: 0 }}>
              <strong>{returning.issued_to}</strong> has <strong>{returning.outstanding}</strong> {returning.unit} of <strong>{returning.item_name}</strong>.
            </p>
            <div className="form-field">
              <label htmlFor="ret-qty">How many are returned?</label>
              <input id="ret-qty" type="number" min="1" max={returning.outstanding} step="1" value={retQty} onChange={(e) => setRetQty(e.target.value)} required />
            </div>
            <div className="form-field">
              <label htmlFor="ret-dmg">Of these, how many are damaged?</label>
              <input id="ret-dmg" type="number" min="0" step="1" value={retDamaged} onChange={(e) => setRetDamaged(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="ret-date">Return date</label>
              <input id="ret-date" type="date" value={retDate} onChange={(e) => setRetDate(e.target.value)} required />
            </div>
            <div className="form-field">
              <label htmlFor="ret-note">Note (optional)</label>
              <input id="ret-note" value={retNote} onChange={(e) => setRetNote(e.target.value)} maxLength={300} />
            </div>
            {problem ? <p className="error-text">{problem}</p> : null}
            <div style={{ display: "flex", gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>Save return</button>
              <button type="button" className="btn btn-outline" onClick={() => setReturning(null)}>Cancel</button>
            </div>
          </form>
        </InvModal>
      ) : null}
    </AdminLayout>
  );
}
