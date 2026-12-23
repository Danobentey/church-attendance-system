"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { createEvent, type EventCategory } from "@/app/lib/events";

export default function OneOffServiceForm({ today, zones }: { today: string; zones: { id: string; name: string }[] }) {
  const id = useId();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  return <form aria-labelledby={`${id}-heading`} className="border-t border-zinc-200 p-5" onSubmit={async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setPending(true); setMessage("");
    try {
      const result = await createEvent({ hostZoneId: String(data.get("hostZoneId") || "") || undefined, name: String(data.get("name")), date: String(data.get("date")), category: String(data.get("category")) as EventCategory });
      setMessage(result.ok ? "One-off service saved. It appears in Today's Services on its date." : result.error);
      if (result.ok) { form.reset(); router.refresh(); }
    } catch { setMessage("Could not save the service. Please try again."); }
    finally { setPending(false); }
  }}>
    <h2 id={`${id}-heading`} className="font-semibold">Add a one-off service</h2>
    <p className="mt-1 text-sm text-zinc-500">For a special event on one date. This does not change recurring schedules.</p>
    <fieldset disabled={pending} className="mt-4 grid gap-4 sm:grid-cols-3"><legend className="sr-only">Service details</legend>
      <div><label htmlFor={`${id}-name`} className="block text-sm font-medium">Name (required)</label><input id={`${id}-name`} name="name" required maxLength={200} className="mt-1 min-h-12 w-full rounded border border-zinc-500 px-3 text-base" /></div>
      <div><label htmlFor={`${id}-date`} className="block text-sm font-medium">Date (required)</label><input id={`${id}-date`} type="date" name="date" defaultValue={today} required className="mt-1 min-h-12 w-full rounded border border-zinc-500 px-3 text-base" /></div>
      <div><label htmlFor={`${id}-category`} className="block text-sm font-medium">Category</label><select id={`${id}-category`} name="category" className="mt-1 min-h-12 w-full rounded border border-zinc-500 px-3 text-base"><option value="church_service">Church service</option><option value="seminar">Seminar</option><option value="lecture">Lecture</option><option value="other">Other</option></select></div>
      <div><label htmlFor={`${id}-host`} className="block text-sm font-medium">Host zone</label><select id={`${id}-host`} name="hostZoneId" className="mt-1 min-h-12 w-full rounded border border-zinc-500 px-3 text-base"><option value="">Church-wide service</option>{zones.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></div>
      <button type="submit" className="min-h-12 rounded bg-zinc-900 px-4 font-semibold text-white disabled:opacity-50">{pending ? "Saving…" : "Add service"}</button>
    </fieldset>
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </form>;
}
