"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Church, Loader2 } from "lucide-react";
import { recordTabletAttendance } from "@/app/lib/tablet-attendance-actions";
import styles from "./tablet.module.css";

type Member = { id: string; name: string; zoneId: string };
type Choice = { id: string; name: string };

export default function TabletCheckIn({ zones, members, services, initialServiceId, today }: {
  zones: Choice[]; members: Member[]; services: Choice[]; initialServiceId: string; today: string;
}) {
  const [serviceId, setServiceId] = useState(initialServiceId);
  const [zoneId, setZoneId] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const selectedZone = zones.find(zone => zone.id === zoneId);
  const zoneMembers = useMemo(() => members.filter(member => member.zoneId === zoneId), [members, zoneId]);

  useEffect(() => {
    if (!success) return;
    const element = dialog.current;
    element?.showModal();
    const timer = window.setTimeout(() => element?.close(), 2500);
    return () => window.clearTimeout(timer);
  }, [success]);

  useEffect(() => { heading.current?.focus(); }, [zoneId]);

  function reset() {
    setSuccess(null);
    setZoneId("");
    setError(null);
  }

  async function checkIn(member: Member) {
    if (submitting.current || success || !serviceId) return;
    submitting.current = true;
    setPendingId(member.id);
    setError(null);
    try {
      const result = await recordTabletAttendance(serviceId, member.id);
      if (result.ok) setSuccess(member.name);
      else setError(result.error);
    } catch {
      setError("Attendance could not be saved. Please try again or ask a staff member for help.");
    } finally {
      submitting.current = false;
      setPendingId(null);
    }
  }

  return <main className="min-h-dvh bg-background text-zinc-900">
    <header className="border-b border-zinc-200 bg-white px-5 py-4 sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3"><Church size={28} aria-hidden="true" /><div><p className="font-semibold">Welcome to church</p><p className="text-sm text-zinc-500">Member check-in · {today}</p></div></div>
        <div className="flex flex-wrap items-center gap-4">
          <div><label htmlFor="tablet-service" className="block text-xs font-medium text-zinc-500">Today’s service</label><select id="tablet-service" value={serviceId} disabled={!!pendingId || !!success} onChange={event => { setServiceId(event.target.value); reset(); }} className="min-h-12 max-w-64 rounded-lg border border-zinc-300 bg-white px-3 text-base">
            {!services.length && <option value="">No service today</option>}{services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}
          </select></div>
          <Link href="/check-in" className="inline-flex min-h-12 items-center gap-2 px-3 text-sm font-medium"><ArrowLeft size={16} aria-hidden="true" />Exit tablet mode</Link>
        </div>
      </div>
    </header>

    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-500">{selectedZone ? "Step 2 of 2" : "Step 1 of 2"}</p>
      <h1 ref={heading} tabIndex={-1} className="text-3xl font-semibold tracking-tight sm:text-4xl">{selectedZone ? "Tap your name" : "Select your zone"}</h1>
      <p className="mt-3 text-lg text-zinc-600">{selectedZone ? `${selectedZone.name} · Please mark attendance only for yourself.` : "Two touches and you’re checked in. Please mark only for yourself."}</p>
      {serviceId && <p className="mt-4 rounded-xl border border-zinc-200 bg-white p-4 text-base">Recording for <strong>{services.find(service => service.id === serviceId)?.name}</strong></p>}
      {!serviceId ? <div role="status" className="mt-8 rounded-2xl border border-zinc-300 bg-white p-6"><p className="font-semibold">Check-in is not open yet</p><p className="mt-2 text-zinc-600">Please ask a staff member to select or create today’s service.</p><Link href="/services/today" className="ui-button ui-button-primary mt-4">Staff: set up service</Link></div> : <>
        {selectedZone && <button type="button" disabled={!!pendingId || !!success} onClick={reset} className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 font-medium"><ArrowLeft size={18} aria-hidden="true" />Choose another zone</button>}
        {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-base text-red-800">{error} Please mark only for yourself.</p>}
        <p role="status" className="sr-only">{pendingId ? "Saving your attendance…" : ""}</p>
        {!selectedZone ? <ul aria-label="Zones" className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{zones.map(zone => <li key={zone.id}><button type="button" onClick={() => { setError(null); setZoneId(zone.id); }} className="flex min-h-28 w-full items-center justify-between gap-3 rounded-2xl border border-zinc-300 bg-white p-6 text-left text-xl font-semibold shadow-sm hover:border-zinc-900 hover:bg-zinc-50">{zone.name}<ArrowRight size={22} aria-hidden="true" className="shrink-0" /></button></li>)}</ul> : <ul aria-label={`Members in ${selectedZone.name}`} className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{zoneMembers.map(member => <li key={member.id}><button type="button" disabled={!!pendingId || !!success} onClick={() => checkIn(member)} className="flex min-h-28 w-full items-center justify-between gap-3 rounded-2xl border border-zinc-300 bg-white p-6 text-left text-xl font-semibold shadow-sm hover:border-zinc-900 hover:bg-zinc-50 disabled:opacity-60"><span className="break-words">{member.name}</span>{pendingId === member.id ? <Loader2 size={24} aria-hidden="true" className="shrink-0 animate-spin motion-reduce:animate-none" /> : <Check size={22} aria-hidden="true" className="shrink-0 text-zinc-400" />}</button></li>)}</ul>}
        {(!zones.length || (selectedZone && !zoneMembers.length)) && <p className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 text-lg">{selectedZone ? "No members are listed for this zone yet. Please ask a staff member for help." : "No zones are set up yet. Please ask a staff member for help."}</p>}
      </>}
    </div>

    <dialog ref={dialog} onClose={reset} className={styles.confirmation} aria-labelledby="tablet-success-title" aria-describedby="tablet-success-description">
      <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-zinc-900 text-white"><Check size={40} aria-hidden="true" /></div>
      <h1 id="tablet-success-title" className="text-3xl font-semibold">You’re checked in!</h1>
      <p className="mt-3 text-xl">Thank you, {success}.</p>
      <p id="tablet-success-description" className="mt-5 text-lg font-medium">Please mark attendance only for yourself.</p>
      <p className="mt-3 text-sm text-zinc-500">Returning to zones for the next member…</p>
      <form method="dialog"><button autoFocus className="ui-button ui-button-primary mt-6">Next member</button></form>
    </dialog>
  </main>;
}
