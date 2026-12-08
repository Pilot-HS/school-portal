"use client";

import BooksList from "@/components/BooksList";

export default function TeacherBooksPage() {
  return (
    <div className="portal-main">
      <h1 className="t-page-title">Books</h1>
      <p className="t-hint">Textbooks for each class from the Sindh Textbook Board, plus extra books and notes added by the school.</p>
      <BooksList canPickGrade />
    </div>
  );
}
