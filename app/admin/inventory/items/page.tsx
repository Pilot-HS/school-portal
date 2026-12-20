"use client";

import { useEffect, useMemo, useState } from "react";
import { Package, Pencil, Plus, Search, Trash2 } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { useAdmin } from "@/lib/useAdmin";
import { inventoryApi, useInventory } from "@/lib/inventoryClient";
import { Flash, InvModal, InventoryNav } from "@/components/InventoryUi";
import { ITEM_UNITS, formatMoney } from "@/lib/inventory";
import type { InventoryItem } from "@/lib/inventory";

export default function InventoryItemsPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const { data, loading, error, reload } = useInventory(["items", "categories"]);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [modal, setModal] = useState<null | { mode: "add" | "edit"; item?: InventoryItem }>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [preview, setPreview] = useState("");
  const [removePicture, setRemovePicture] = useState(false);

  const items: InventoryItem[] = data?.items || [];
  const categories: any[] = data?.categories || [];

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("add") === "1") setModal({ mode: "add" });
  }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (q && !`${i.name} ${i.category_name} ${i.description || ""}`.toLowerCase().includes(q)) return false;
      if (category !== "all" && (i.category_id || "none") !== category) return false;
      if (status === "low" && !i.is_low) return false;
      if (status === "out" && i.quantity !== 0) return false;
      if (status === "damaged" && i.damaged_quantity === 0) return false;
      if (status === "issued" && i.issued_qty === 0) return false;
      return true;
    });
  }, [items, search, category, status]);

  function openModal(next: { mode: "add" | "edit"; item?: InventoryItem }) {
    setFormError("");
    setPreview("");
    setRemovePicture(false);
    setModal(next);
  }

  function closeModal() {
    setModal(null);
    setPreview("");
  }

  function pickPicture(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files && e.target.files[0];
    setPreview(file ? URL.createObjectURL(file) : "");
    if (file) setRemovePicture(false);
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modal) return;
    setSaving(true);
    setFormError("");
    const formData = new FormData(e.currentTarget);
    formData.set("action", "save");
    if (modal.mode === "edit" && modal.item) {
      formData.set("id", modal.item.id);
      if (removePicture) formData.set("remove_image", "1");
    }
    const res = await inventoryApi("inventory-item", formData);
    setSaving(false);
    if (!res.ok) {
      setFormError(res.data.error || "Could not save the item");
      return;
    }
    setMessage(modal.mode === "add" ? "Item added." : "Item updated.");
    setProblem("");
    closeModal();
    await reload();
  }

  async function remove(item: InventoryItem) {
    if (!window.confirm(`Delete "${item.name}" and its whole stock history? This cannot be undone.`)) return;
    setMessage("");
    setProblem("");
    const formData = new FormData();
    formData.set("action", "delete");
    formData.set("id", item.id);
    const res = await inventoryApi("inventory-item", formData);
    if (!res.ok) {
      setProblem(res.data.error || "Could not delete the item");
      return;
    }
    setMessage(`"${item.name}" deleted.`);
    await reload();
  }

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  const editing = modal && modal.mode === "edit" ? modal.item : undefined;
  const shownPicture = preview || (!removePicture && editing ? editing.image_url : "");

  return (
    <AdminLayout active="inventory" fullName={fullName}>
      <h1 className="inv-title">Inventory Management</h1>
      <p className="inv-sub">All items the school owns. Change the amount in stock with Stock In / Stock Out.</p>
      <InventoryNav />
      <Flash message={message} error={problem || error} />

      <div className="portal-panel">
        <div className="inv-toolbar">
          <div className="inv-search" style={{ position: "relative", flex: 1, minWidth: 200 }}>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items…"
              aria-label="Search items"
              style={{ width: "100%", boxSizing: "border-box", paddingLeft: 36 }}
            />
            <Search size={16} style={{ position: "absolute", left: 12, top: 13, color: "var(--muted)" }} />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
            <option value="none">Uncategorised</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Stock status">
            <option value="all">All stock levels</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
            <option value="damaged">Has damaged</option>
            <option value="issued">Currently issued</option>
          </select>
          <button type="button" className="btn btn-primary" onClick={() => openModal({ mode: "add" })}>
            <Plus size={16} style={{ verticalAlign: "-3px" }} /> Add item
          </button>
        </div>

        {loading && !data ? (
          <div className="inv-empty">Loading&hellip;</div>
        ) : shown.length === 0 ? (
          <div className="inv-empty">{items.length === 0 ? "No items yet. Tap “Add item” to create the first one." : "No item matches your search."}</div>
        ) : (
          <div className="inv-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>In store</th>
                  <th>In rooms</th>
                  <th>Issued</th>
                  <th>Damaged</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <div className="inv-item-cell">
                        {i.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={i.image_url} alt={i.name} className="inv-thumb" />
                        ) : (
                          <div className="inv-thumb"><Package size={18} /></div>
                        )}
                        <div>
                          <div className="inv-item-name">{i.name}</div>
                          {i.description ? <div className="inv-item-desc">{i.description}</div> : null}
                        </div>
                      </div>
                    </td>
                    <td>{i.category_name}</td>
                    <td>{formatMoney(i.price)}</td>
                    <td>
                      <span className={i.quantity === 0 ? "pill pill-red" : i.is_low ? "pill pill-amber" : "pill pill-green"}>
                        {i.quantity} {i.unit}
                      </span>
                    </td>
                    <td>{i.allocated_qty}</td>
                    <td>{i.issued_qty}</td>
                    <td>{i.damaged_quantity > 0 ? <span className="pill pill-red">{i.damaged_quantity}</span> : 0}</td>
                    <td>
                      <div className="inv-actions">
                        <button type="button" className="inv-icon-btn" onClick={() => openModal({ mode: "edit", item: i })}>
                          <Pencil size={14} /> Edit
                        </button>
                        <button type="button" className="inv-icon-btn danger" onClick={() => remove(i)}>
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="inv-hint">{shown.length} of {items.length} items</p>
          </div>
        )}
      </div>

      {modal ? (
        <InvModal title={modal.mode === "add" ? "Add item" : "Edit item"} onClose={closeModal} wide>
          <form onSubmit={save}>
            <div className="form-field">
              <label htmlFor="item-name">Item name</label>
              <input id="item-name" name="name" defaultValue={editing ? editing.name : ""} maxLength={80} required />
            </div>
            <div className="inv-form-grid">
              <div className="form-field">
                <label htmlFor="item-category">Category</label>
                <select id="item-category" name="category_id" defaultValue={editing ? editing.category_id || "" : ""}>
                  <option value="">Uncategorised</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="item-unit">Unit</label>
                <select id="item-unit" name="unit" defaultValue={editing ? editing.unit : "pcs"}>
                  {ITEM_UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="item-price">Price per unit (Rs.)</label>
                <input id="item-price" name="price" type="number" min="0" step="any" defaultValue={editing ? editing.price : 0} />
              </div>
              {modal.mode === "add" ? (
                <div className="form-field">
                  <label htmlFor="item-qty">Quantity in stock now</label>
                  <input id="item-qty" name="quantity" type="number" min="0" step="1" defaultValue={0} />
                </div>
              ) : (
                <div className="form-field">
                  <label>Quantity in store</label>
                  <input value={editing ? `${editing.quantity} ${editing.unit}` : ""} readOnly />
                  <p className="inv-hint">Change it with Stock In / Stock Out.</p>
                </div>
              )}
              <div className="form-field">
                <label htmlFor="item-low">Alert when stock is at or below</label>
                <input id="item-low" name="low_stock_level" type="number" min="0" step="1" defaultValue={editing ? editing.low_stock_level : 5} />
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="item-desc">Description</label>
              <textarea id="item-desc" name="description" className="inv-textarea" defaultValue={editing ? editing.description || "" : ""} maxLength={500} />
            </div>
            <div className="form-field">
              <label htmlFor="item-image">Picture (optional)</label>
              {shownPicture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shownPicture} alt="Item" style={{ width: 90, height: 90, objectFit: "cover", borderRadius: 10, display: "block", marginBottom: 8 }} />
              ) : null}
              <input id="item-image" name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={pickPicture} />
              {editing && editing.image_url && !preview ? (
                <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, fontWeight: 400 }}>
                  <input type="checkbox" checked={removePicture} onChange={(e) => setRemovePicture(e.target.checked)} style={{ width: "auto" }} />
                  Remove the current picture
                </label>
              ) : null}
            </div>
            {formError ? <p className="error-text">{formError}</p> : null}
            <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : modal.mode === "add" ? "Add item" : "Save changes"}
              </button>
              <button type="button" className="btn btn-outline" onClick={closeModal}>Cancel</button>
            </div>
          </form>
        </InvModal>
      ) : null}
    </AdminLayout>
  );
}
