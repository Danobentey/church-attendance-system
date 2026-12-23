"use client";

import PageHeader, { secondaryButton } from "../../../_components/ui/PageHeader";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

type Note = {
  id: string;
  author: string;
  date: string;
  text: string;
};

const initialNotes: Note[] = [];

export default function NotesPage() {
  const params = useParams();
  const personIdParam = params.personId;
  const personId = Array.isArray(personIdParam)
    ? personIdParam[0]
    : (personIdParam ?? "");
  const [notes, setNotes] = useState<Note[]>(initialNotes);
  const [text, setText] = useState("");

  function addNote() {
    const trimmed = text.trim();
    if (!trimmed) return;

    const next: Note = {
      id: String(Date.now()),
      author: "You",
      date: "—",
      text: trimmed,
    };

    setNotes((prev) => [next, ...prev]);
    setText("");
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Person profile" title="Notes" description="Write a temporary follow-up or reminder for this person." actions={<Link href={`/people/${personId}`} className={secondaryButton}>Back to profile</Link>} />
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Notes in this view are temporary and clear when you leave. They are not saved to the person’s record.</p>

      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <div className="mb-3 text-sm font-semibold">Add note</div>
        <form onSubmit={(event) => { event.preventDefault(); addNote(); }} className="flex flex-col gap-2 sm:flex-row">
          <input aria-label="Temporary note" name="note" required
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="h-10 flex-1 rounded-md border border-zinc-300 px-3 text-sm outline-none focus:border-zinc-900"
            placeholder="Type a note (follow-up, prayer, etc.)"
          />
          <button
            type="submit"
            className="h-10 rounded-md bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            Add
          </button>
        </form>

        <div className="mt-5 flex flex-col gap-2">
          {notes.map((n) => (
            <div key={n.id} className="rounded-lg border border-zinc-200 p-3">
              <div className="text-xs text-zinc-500">
                {n.author} • {n.date}
              </div>
              <div className="mt-1 text-sm">{n.text}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
