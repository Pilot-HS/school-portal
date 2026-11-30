import { supabase } from "@/lib/supabaseClient";
import { sortClasses } from "@/lib/classSort";

// All classes, already in the right order. Use it wherever a list of classes is needed.
export function fetchClasses() {
  return supabase
    .from("classes")
    .select("*")
    .order("grade")
    .then((r: any) => ({ ...r, data: sortClasses(r.data || []) }));
}
