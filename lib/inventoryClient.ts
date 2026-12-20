"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

// Talks to the inventory API (admin only). Sends either JSON or form data (for pictures).
export async function inventoryApi(endpoint: string, body: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token || "";
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  try {
    const res = await fetch(`/api/admin/${endpoint}`, {
      method: "POST",
      headers: isForm ? { Authorization: `Bearer ${token}` } : { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: isForm ? (body as FormData) : JSON.stringify(body),
    });
    let data: any = {};
    try {
      data = await res.json();
    } catch {
      data = { error: "Unexpected reply from the server" };
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Could not reach the server. Check your internet and try again." } };
  }
}

// Loads the parts of the inventory a page needs, for example useInventory(["items", "locations"]).
export function useInventory(sets: string[], extra?: Record<string, unknown>) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const key = JSON.stringify([sets, extra || {}]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await inventoryApi("inventory-data", { sets, ...(extra || {}) });
    if (res.ok) {
      setData(res.data);
      setError("");
    } else {
      setError(res.data.error || "Could not load the inventory");
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, error, reload: load };
}
