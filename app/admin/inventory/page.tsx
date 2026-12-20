"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AlertTriangle, ClipboardCheck, MapPin, Package, Users, Wrench } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { useAdmin } from "@/lib/useAdmin";
import { useInventory } from "@/lib/inventoryClient";
import { Flash, InventoryNav, StatCard } from "@/components/InventoryUi";
import { formatDateTime, formatMoney, locationKindLabel, txnLabel, txnPill } from "@/lib/inventory";
import type { InventoryItem } from "@/lib/inventory";

export default function InventoryDashboardPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const { data, loading, error } = useInventory(["items", "locations", "transactions"], { limit: 8 });

  const items: InventoryItem[] = useMemo(() => (data?.items || []).filter((i: InventoryItem) => i.is_active), [data]);
  const locations: any[] = data?.locations || [];
  const recent: any[] = data?.transactions || [];

  const stats = useMemo(() => {
    let units = 0;
    let available = 0;
    let issued = 0;
    let allocated = 0;
    let damaged = 0;
    let value = 0;
    for (const i of items) {
      units += i.total_qty;
      available += i.quantity;
      issued += i.issued_qty;
      allocated += i.allocated_qty;
      damaged += i.damaged_quantity;
      value += i.price * i.total_qty;
    }
    const low = items.filter((i) => i.is_low).sort((a, b) => a.quantity - b.quantity);
    return { units, available, issued, allocated, damaged, value, low };
  }, [items]);

  const byCategory = useMemo(() => {
    const map = new Map<string, { name: string; kinds: number; units: number }>();
    for (const i of items) {
      const row = map.get(i.category_name) || { name: i.category_name, kinds: 0, units: 0 };
      row.kinds += 1;
      row.units += i.total_qty;
      map.set(i.category_name, row);
    }
    return Array.from(map.values()).sort((a, b) => b.units - a.units);
  }, [items]);

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  const busyRooms = locations.filter((l) => l.total_units > 0).sort((a, b) => b.total_units - a.total_units).slice(0, 8);

  return (
    <AdminLayout active="inventory" fullName={fullName}>
      <h1 className="inv-title">Inventory Management</h1>
      <p className="inv-sub">Everything the school owns: what is in the store, in each room, with each teacher, and what needs buying.</p>
      <InventoryNav />
      <Flash error={error} />

      <div className="inv-stats">
        <StatCard
          icon={<Package size={20} />}
          tone="blue"
          value={items.length}
          label="Total inventory items"
          sub={`${stats.units} units · ${formatMoney(stats.value)}`}
        />
        <StatCard icon={<ClipboardCheck size={20} />} tone="green" value={stats.available} label="Available stock (in store)" />
        <StatCard icon={<MapPin size={20} />} tone="blue" value={stats.allocated} label="In rooms & departments" />
        <StatCard icon={<Users size={20} />} tone="amber" value={stats.issued} label="Issued items (not returned)" />
        <StatCard icon={<AlertTriangle size={20} />} tone="red" value={stats.low.length} label="Low stock alerts" />
        <StatCard icon={<Wrench size={20} />} tone="red" value={stats.damaged} label="Damaged items" />
      </div>

      <div className="inv-toolbar no-print">
        <Link href="/admin/inventory/items?add=1" className="btn btn-primary">+ Add item</Link>
        <Link href="/admin/inventory/stock" className="btn btn-outline">Stock in / out</Link>
        <Link href="/admin/inventory/locations" className="btn btn-outline">Place in a room</Link>
        <Link href="/admin/inventory/issues" className="btn btn-outline">Issue to teacher</Link>
      </div>

      <div className="inv-grid-2">
        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}>Low stock alerts</h2>
          {loading && !data ? (
            <div className="inv-empty">Loading&hellip;</div>
          ) : stats.low.length === 0 ? (
            <div className="inv-empty">No item is running low. 👍</div>
          ) : (
            <div className="inv-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>In store</th>
                    <th>Alert at</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {stats.low.slice(0, 8).map((i) => (
                    <tr key={i.id}>
                      <td>{i.name}</td>
                      <td>
                        <span className={i.quantity === 0 ? "pill pill-red" : "pill pill-amber"}>{i.quantity === 0 ? "Out of stock" : `${i.quantity} ${i.unit}`}</span>
                      </td>
                      <td>{i.low_stock_level}</td>
                      <td>
                        <Link href={`/admin/inventory/stock?item=${encodeURIComponent(i.name)}`} className="inv-icon-btn">Stock in</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {stats.low.length > 8 ? <p className="inv-hint">+ {stats.low.length - 8} more. See the Low stock report.</p> : null}
            </div>
          )}
        </div>

        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}>Recent activity</h2>
          {loading && !data ? (
            <div className="inv-empty">Loading&hellip;</div>
          ) : recent.length === 0 ? (
            <div className="inv-empty">Nothing recorded yet. Add an item to start.</div>
          ) : (
            <div className="inv-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Item</th>
                    <th>What</th>
                    <th>Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((t) => (
                    <tr key={t.id}>
                      <td>{formatDateTime(t.created_at)}</td>
                      <td>{t.item_name}</td>
                      <td>
                        <span className={txnPill(t.type)}>{txnLabel(t.type)}</span>
                      </td>
                      <td>{t.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="inv-hint"><Link href="/admin/inventory/stock">See full history</Link></p>
            </div>
          )}
        </div>

        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}>Rooms &amp; departments</h2>
          {busyRooms.length === 0 ? (
            <div className="inv-empty">No item has been placed in a room yet.</div>
          ) : (
            <div className="inv-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Place</th>
                    <th>Type</th>
                    <th>Units</th>
                  </tr>
                </thead>
                <tbody>
                  {busyRooms.map((l) => (
                    <tr key={l.id}>
                      <td>{l.name}</td>
                      <td>{locationKindLabel(l.kind)}</td>
                      <td>{l.total_units}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}>By category</h2>
          {byCategory.length === 0 ? (
            <div className="inv-empty">No items yet.</div>
          ) : (
            <div className="inv-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Items</th>
                    <th>Total units</th>
                  </tr>
                </thead>
                <tbody>
                  {byCategory.map((c) => (
                    <tr key={c.name}>
                      <td>{c.name}</td>
                      <td>{c.kinds}</td>
                      <td>{c.units}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
