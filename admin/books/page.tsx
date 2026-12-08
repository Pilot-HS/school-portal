"use client";

import { useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import BooksList from "@/components/BooksList";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";

export default function AdminBooksPage() {
  const { loading, fullName } = useAdmin();
  const [refresh, setRefresh] = useState(0);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [grade, setGrade] = useState("");
  const [subject, setSubject] = useState("");
  const [medium, setMedium] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const { ok, data } = await teacherApi("/api/admin/books", { body: { title, url, grade, subject, medium, note } });
    if (!ok) { setMsg({ type: "error", text: data.error || "Could not add the book." }); return; }
    setMsg({ type: "success", text: "Book added." });
    setTitle(""); setUrl(""); setSubject(""); setNote("");
    setRefresh((n) => n + 1);
  }

  async function remove(id: string) {
    if (!window.confirm("Remove this book from the list?")) return;
    await teacherApi("/api/admin/books", { body: { action: "delete", id } });
    setRefresh((n) => n + 1);
  }

  if (loading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="books" fullName={fullName}>
      <h1 className="t-page-title">Books</h1>
      <div className="portal-panel" style={{ maxWidth: 560 }}>
        <h2>Add an Extra Book or Notes</h2>
        <p className="form-note" style={{ marginTop: 0 }}>The Sindh Textbook Board books are already listed for classes VI to X. Use this for extra material: a Google Drive PDF, a publisher page, class notes.</p>
        <form onSubmit={add}>
          <div className="form-field"><label htmlFor="b_title">Title</label><input id="b_title" required value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="form-field"><label htmlFor="b_url">Link (http...)</label><input id="b_url" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" /></div>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="b_grade">Class</label>
              <select id="b_grade" value={grade} onChange={(e) => setGrade(e.target.value)}>
                <option value="">All classes</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((g) => <option key={g} value={g}>Class {g}</option>)}
              </select>
            </div>
            <div className="form-field"><label htmlFor="b_medium">Medium</label>
              <select id="b_medium" value={medium} onChange={(e) => setMedium(e.target.value)}><option value="">Any</option><option>English</option><option>Urdu</option><option>Sindhi</option></select>
            </div>
            <div className="form-field"><label htmlFor="b_subject">Subject</label><input id="b_subject" value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
            <div className="form-field"><label htmlFor="b_note">Note</label><input id="b_note" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          </div>
          <button className="btn btn-primary" type="submit">Add book</button>
          {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}
        </form>
      </div>
      <BooksList key={refresh} canPickGrade onDelete={remove} />
    </AdminLayout>
  );
}
