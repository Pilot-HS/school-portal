"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { useAdmin } from "@/lib/useAdmin";
import { inventoryApi, useInventory } from "@/lib/inventoryClient";
import { Flash, InvModal, InventoryNav } from "@/components/InventoryUi";

export default function InventoryCategoriesPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const { data, loading, error, reload } = useInventory(["categories"]);
  const [newName, setNewName] = useState("");
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [editName, setEditName] = useState("");

  const categories: any[] = data?.categories || [];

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

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await run({ action: "add_category", name: newName })) setNewName("");
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    if (await run({ action: "rename_category", id: editing.id, name: editName })) setEditing(null);
  }

  async function remove(c: any) {
    if (!window.confirm(`Delete the category "${c.name}"?`)) return;
    await run({ action: "delete_category", id: c.id });
  }

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="inventory" fullName={fullName}>
      <h1 className="inv-title">Inventory Management</h1>
      <p className="inv-sub">Group your items. The seven standard categories are ready; add your own whenever you need one.</p>
      <InventoryNav />
      <Flash message={message} error={problem || error} />

      <div className="inv-grid-2">
        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}>Add a category</h2>
          <form onSubmit={add}>
            <div className="form-field">
              <label htmlFor="cat-name">Category name</label>
              <input id="cat-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="For example: Music Instruments" maxLength={40} required />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Plus size={16} style={{ verticalAlign: "-3px" }} /> Add category
            </button>
          </form>
        </div>

        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}>All categories</h2>
          {loading && !data ? (
            <div className="inv-empty">Loading&hellip;</div>
          ) : categories.length === 0 ? (
            <div className="inv-empty">No categories yet.</div>
          ) : (
            <div className="inv-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Items</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{c.item_count}</td>
                      <td>
                        <div className="inv-actions">
                          <button type="button" className="inv-icon-btn" onClick={() => { setEditing(c); setEditName(c.name); }}>
                            <Pencil size={14} /> Rename
                          </button>
                          <button type="button" className="inv-icon-btn danger" onClick={() => remove(c)} disabled={busy}>
                            <Trash2 size={14} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {editing ? (
        <InvModal title="Rename category" onClose={() => setEditing(null)}>
          <form onSubmit={rename}>
            <div className="form-field">
              <label htmlFor="cat-edit">Category name</label>
              <input id="cat-edit" value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={40} required />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>Save</button>
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        </InvModal>
      ) : null}
    </AdminLayout>
  );
}
