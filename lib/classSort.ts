// Tidy handling of class names: Class 6, 7, 8, 9, 10 in order, and sections A, B, C, D in order.

export function sortClasses<T extends { grade?: any; section?: any }>(list: T[]): T[] {
  return list.slice().sort((a, b) => {
    const ga = parseFloat(String(a.grade));
    const gb = parseFloat(String(b.grade));
    if (!isNaN(ga) && !isNaN(gb) && ga !== gb) return ga - gb;
    const g = String(a.grade ?? "").localeCompare(String(b.grade ?? ""), undefined, { numeric: true });
    if (g !== 0) return g;
    return String(a.section ?? "").trim().toUpperCase().localeCompare(String(b.section ?? "").trim().toUpperCase());
  });
}

export const cleanGrade = (v: unknown) => String(v ?? "").replace(/\D/g, "").replace(/^0+/, "").slice(0, 2);
export const cleanSection = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
