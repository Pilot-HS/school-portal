"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { useAdmin } from "@/lib/useAdmin";
import { inventoryApi, useInventory } from "@/lib/inventoryClient";
import { Flash, InvModal, InventoryNav, ItemPicker, findItemByName } from "@/components/InventoryUi";
import { LOCATION_KINDS, locationKindLabel } from "@/lib/inventory";
import type { InventoryItem } from "@/lib/inventory";

export default function InventoryLocationsPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const { data, loading, error, reload } = useInventory(["items", "locations", "allocations"]);

  const items: InventoryItem[] = useMemo(() => data?.items || [], [data]);
  const locations: any[] = data?.locations || [];
  const allocations: any[] = data?.allocations || [];

  const [itemText, setItemText] = useState("");
  const [locationId, setLocationId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState("classroom");
  const [filterPlace, setFilterPlace] = useState("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [giveBack, setGiveBack] = useState<any>(null);
  const [backQty, setBackQty] = useState("");
  const [backNote, setBackNote] = useState("");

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

  async function place(e: React.FormEvent) {
    e.preventDefault();
    const item = findItemByName(items, itemText);
    if (!item) {
      setProblem("Pick an item from the list that appears while you type.");
      return;
    }
    if (!locationId) {
      setProblem("Choose a room or department.");
      return;
    }
    if (await run({ action: "allocate", item_id: item.id, location_id: locationId, quantity, note })) {
      setQuantity("");
      setNote("");
    }
  }

  async function addPlace(e: React.FormEvent) {
    e.preventDefault();
    if (await run({ action: "add_location", name: newName, kind: newKind })) setNewName("");
  }

  async function removePlace(l: any) {
    if (!window.confirm(`Delete "${l.name}"?`)) return;
    await run({ action: "delete_location", id: l.id });
    if (filterPlace === l.id) setFilterPlace("all");
  }

  async function sendBack(e: React.FormEvent) {
    e.preventDefault();
    if (!giveBack) return;
    if (await run({ action: "deallocate", item_id: giveBack.item_id, location_id: giveBack.location_id, quantity: backQty, note: backNote })) {
      setGiveBack(null);
    }
  }

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allocations.filter((a) => {
      if (filterPlace !== "all" && a.location_id !== filterPlace) return false;
      if (q && !`${a.item_name} ${a.location_name} ${a.category_name}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allocations, filterPlace, search]);

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="inventory" fullName={fullName}>
      <h1 className="inv-title">Inventory Management</h1>
      <p className="inv-sub">Put items in classrooms (Green, Yellow, Blue, Purple), offices, laboratories and departments, and see what is where.</p>
      <InventoryNav />
      <Flash message={message} error={problem || error} />

      <div className="inv-grid-2">
        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}>Place an item in a room</h2>
          <form onSubmit={place}>
            <ItemPicker id="loc-item" label="Item (from the store)" items={items} value={itemText} onChange={setItemText} />
            <div className="inv-form-grid">
              <div className="form-field">
                <label htmlFor="loc-place">Room / department</label>
                <select id="loc-place" value={locationId} onChange={(e) => setLocationId(e.target.value)} required>
                  <option value="">Choose…</option>
                  {LOCATION_KINDS.map((k) => {
                    const group = locations.filter((l) => l.kind === k.value);
                    if (group.length === 0) return null;
                    return (
                      <optgroup key={k.value} label={k.label}>
                        {group.map((l) => (
                          <option key={l.id} value={l.id}>{l.name}</option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="loc-qty">Quantity</label>
                <input id="loc-qty" type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="loc-note">Note (optional)</label>
              <input id="loc-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>Place item</button>
          </form>
        </div>

        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}>Add a room or department</h2>
          <form onSubmit={addPlace}>
            <div className="form-field">
              <label htmlFor="new-place">Name</label>
              <input id="new-place" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="For example: Class 9 Room 2" maxLength={60} required />
            </div>
            <div className="form-field">
              <label htmlFor="new-kind">Type</label>
              <select id="new-kind" value={newKind} onChange={(e) => setNewKind(e.target.value)}>
                {LOCATION_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-outline" disabled={busy}>
              <Plus size={16} style={{ verticalAlign: "-3px" }} /> Add
            </button>
          </form>
        </div>
      </div>

      <div className="portal-panel" style={{ marginTop: 18 }}>
        <h2 style={{ marginTop: 0 }}>Where everything is</h2>
        <div className="inv-chips">
          <button type="button" className={filterPlace === "all" ? "inv-chip active" : "inv-chip"} onClick={() => setFilterPlace("all")}>All places</button>
          {locations.map((l) => (
            <button key={l.id} type="button" className={filterPlace === l.id ? "inv-chip active" : "inv-chip"} onClick={() => setFilterPlace(l.id)}>
              {l.name} ({l.total_units})
            </button>
          ))}
        </div>
        <div className="inv-toolbar">
          <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item or room…"
              aria-label="Search"
              style={{ width: "100%", boxSizing: "border-box", paddingLeft: 36 }}
            />
            <Search size={16} style={{ position: "absolute", left: 12, top: 13, color: "var(--muted)" }} />
          </div>
        </div>
        {loading && !data ? (
          <div className="inv-empty">Loading&hellip;</div>
        ) : shown.length === 0 ? (
          <div className="inv-empty">Nothing has been placed here yet.</div>
        ) : (
          <div className="inv-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Room / department</th>
                  <th>Type</th>
                  <th>Item</th>
                  <th>Category</th>
                  <th>Quantity</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id}>
                    <td>{a.location_name}</td>
                    <td>{locationKindLabel(a.location_kind)}</td>
                    <td>{a.item_name}</td>
                    <td>{a.category_name}</td>
                    <td>{a.quantity} {a.unit}</td>
                    <td>
                      <button type="button" className="inv-icon-btn" onClick={() => { setGiveBack(a); setBackQty(String(a.quantity)); setBackNote(""); setProblem(""); }}>
                        Return to store
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="portal-panel" style={{ marginTop: 18 }}>
        <h2 style={{ marginTop: 0 }}>All rooms &amp; departments</h2>
        <div className="inv-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Kinds of item</th>
                <th>Total units</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {locations.map((l) => (
                <tr key={l.id}>
                  <td>{l.name}</td>
                  <td>{locationKindLabel(l.kind)}</td>
                  <td>{l.item_kinds}</td>
                  <td>{l.total_units}</td>
                  <td>
                    <button type="button" className="inv-icon-btn danger" onClick={() => removePlace(l)} disabled={busy}>
                      <Trash2 size={14} /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {giveBack ? (
        <InvModal title="Return to store" onClose={() => setGiveBack(null)}>
          <form onSubmit={sendBack}>
            <p style={{ marginTop: 0 }}>
              <strong>{giveBack.item_name}</strong> from <strong>{giveBack.location_name}</strong> (now {giveBack.quantity} there).
            </p>
            <div className="form-field">
              <label htmlFor="back-qty">How many come back?</label>
              <input id="back-qty" type="number" min="1" max={giveBack.quantity} step="1" value={backQty} onChange={(e) => setBackQty(e.target.value)} required />
            </div>
            <div className="form-field">
              <label htmlFor="back-note">Note (optional)</label>
              <input id="back-note" value={backNote} onChange={(e) => setBackNote(e.target.value)} maxLength={300} />
            </div>
            {problem ? <p className="error-text">{problem}</p> : null}
            <div style={{ display: "flex", gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>Return to store</button>
              <button type="button" className="btn btn-outline" onClick={() => setGiveBack(null)}>Cancel</button>
            </div>
          </form>
        </InvModal>
      ) : null}
    </AdminLayout>
  );
}
