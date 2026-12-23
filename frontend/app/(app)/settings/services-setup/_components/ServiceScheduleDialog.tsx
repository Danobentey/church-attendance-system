"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { CalendarDays, LoaderCircle, X } from "lucide-react";
import { saveRecurringService } from "@/app/lib/service-actions";
import type { EventCategory } from "@/app/lib/events";
import { SERVICE_CATEGORIES, WEEKDAYS, scheduleDescription, type RecurringService } from "./service-types";
import styles from "./ServiceScheduleDialog.module.css";

type Props = {
  service: RecurringService | null;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export default function ServiceScheduleDialog({ service, onClose, onSaved }: Props) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const discardRef = useRef<HTMLButtonElement>(null);
  const firstDayRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const pressedOutside = useRef(false);
  const [name, setName] = useState(service?.name ?? "");
  const [category, setCategory] = useState<EventCategory>(service?.category ?? "church_service");
  const [weekdays, setWeekdays] = useState<number[]>(service?.weekdays ?? [0]);
  const [perZone, setPerZone] = useState(service?.perZone ?? false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [daysInvalid, setDaysInvalid] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const dirty = perZone !== (service?.perZone ?? false) || name !== (service?.name ?? "") || category !== (service?.category ?? "church_service") ||
    [...weekdays].sort().join() !== [...(service?.weekdays ?? [0])].sort().join();

  useEffect(() => {
    // React's autoFocus runs on mount, while the dialog is still closed. Set the
    // native attribute before showModal so the browser picks the name field.
    nameRef.current?.setAttribute("autofocus", "");
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    if (confirmDiscard) discardRef.current?.focus();
  }, [confirmDiscard]);

  function requestDismiss() {
    if (savingRef.current) return;
    if (dirty) setConfirmDiscard(true);
    else dialogRef.current?.close();
  }

  function outside(event: { clientX: number; clientY: number }) {
    const bounds = dialogRef.current?.getBoundingClientRect();
    return bounds && (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    setConfirmDiscard(false);
    if (!weekdays.length) {
      setDaysInvalid(true);
      setError("Choose at least one day for this service.");
      firstDayRef.current?.focus();
      return;
    }
    savingRef.current = true;
    setPending(true);
    setError("");
    try {
      const result = await saveRecurringService({
        id: service?.id, name, category, weekdays, perZone, active: service?.active ?? true,
      });
      if (!result.ok) {
        setError(result.error);
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      dialogRef.current?.close();
      onSaved(service ? `Changes to ${name.trim()} saved.` : `${name.trim()} added to recurring services.`);
    } catch {
      setError("We couldn’t save this service. Your changes are still here. Please try again.");
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      savingRef.current = false;
      setPending(false);
    }
  }

  const fieldClass = "min-h-12 w-full rounded-lg border border-zinc-400 bg-white px-3 text-base placeholder:text-zinc-400";
  const secondaryButton = "inline-flex min-h-12 items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50";

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      {...{ closedby: pending || confirmDiscard ? "none" : "any" }}
      onClose={onClose}
      onCancel={(event) => {
        if (savingRef.current || dirty) {
          event.preventDefault();
          if (!savingRef.current) setConfirmDiscard(true);
        }
      }}
      onPointerDown={(event) => {
        // Safari fallback: do not dismiss when a text selection ends on the backdrop.
        if (!("closedBy" in HTMLDialogElement.prototype)) pressedOutside.current = !!outside(event);
      }}
      onPointerUp={(event) => {
        if (!("closedBy" in HTMLDialogElement.prototype) && pressedOutside.current && outside(event)) requestDismiss();
        pressedOutside.current = false;
      }}
    >
      <form onSubmit={submit} className={styles.form} aria-labelledby={`${id}-title`}>
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-200 p-5 sm:px-6">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-medium text-zinc-500"><CalendarDays aria-hidden="true" size={15} />Recurring schedule</p>
            <h1 id={`${id}-title`} className="text-xl font-semibold tracking-tight">{service ? "Edit recurring service" : "Add recurring service"}</h1>
            <p id={`${id}-description`} className="mt-1 text-sm text-zinc-500">Choose a name and the days this service repeats.</p>
          </div>
          <button type="button" onClick={requestDismiss} disabled={pending} aria-label="Close service form" className="-mr-2 -mt-2 inline-flex min-h-12 min-w-12 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50"><X size={20} aria-hidden="true" /></button>
        </header>

        <div className={`${styles.fields} space-y-6 px-5 py-6 sm:px-6`}>
          <fieldset disabled={pending} className="space-y-6">
            <legend className="sr-only">Service details</legend>
            <div>
              <label htmlFor={`${id}-name`} className="mb-2 block text-sm font-medium">Service name <span className="font-normal text-zinc-500">(required)</span></label>
              <input ref={nameRef} id={`${id}-name`} name="name" aria-invalid={!!error && !name.trim() || undefined} aria-describedby={error && !name.trim() ? `${id}-error` : undefined} required maxLength={200} placeholder="e.g. Sunday Worship" value={name} onChange={(event) => { setName(event.target.value); if (!daysInvalid) setError(""); }} className={fieldClass} />
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">Category</legend>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(SERVICE_CATEGORIES).map(([value, label]) => (
                  <label key={value} htmlFor={`${id}-${value}`} className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-sm ${category === value ? "border-zinc-900 bg-zinc-50" : "border-zinc-300 hover:bg-zinc-50"}`}>
                    <input id={`${id}-${value}`} type="radio" name="category" value={value} checked={category === value} onChange={() => { setCategory(value as EventCategory); if (!daysInvalid) setError(""); }} className="h-4 w-4 shrink-0 accent-zinc-900" />{label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div><label htmlFor={`${id}-per-zone`} className="flex min-h-12 items-center gap-3 text-sm font-medium"><input id={`${id}-per-zone`} type="checkbox" checked={perZone} onChange={event => setPerZone(event.target.checked)} aria-describedby={`${id}-per-zone-hint`} className="h-5 w-5" />Separate meeting for each zone</label><p id={`${id}-per-zone-hint`} className="mt-1 text-xs text-zinc-500">Use for zonal fellowships. Creates one dated service per host zone; members may visit other zones. Existing history is kept.</p></div>
            <fieldset aria-describedby={`${id}-days-hint${daysInvalid ? ` ${id}-error` : ""}`} aria-invalid={daysInvalid || undefined}>
              <legend className="text-sm font-medium">Repeat on <span className="font-normal text-zinc-500">(choose at least one)</span></legend>
              <p id={`${id}-days-hint`} className="mb-3 mt-1 text-xs text-zinc-500">Select all days for a daily service. Dates follow Lagos time (WAT).</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {WEEKDAYS.map((day, index) => (
                  <label key={day} htmlFor={`${id}-day-${index}`} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${weekdays.includes(index) ? "border-zinc-900 bg-zinc-50" : "border-zinc-300 hover:bg-zinc-50"}`}>
                    <input ref={index === 0 ? firstDayRef : undefined} id={`${id}-day-${index}`} type="checkbox" name="weekdays" value={index} checked={weekdays.includes(index)} onChange={(event) => {
                      setWeekdays((current) => event.target.checked ? [...current, index].sort() : current.filter((day) => day !== index));
                      setDaysInvalid(false); setError("");
                    }} className="h-4 w-4 shrink-0 accent-zinc-900" />{day}
                  </label>
                ))}
              </div>
              {weekdays.length > 0 && <p className="mt-3 text-sm text-zinc-600">{scheduleDescription(weekdays)}</p>}
            </fieldset>
          </fieldset>
          {error && <p ref={errorRef} id={`${id}-error`} role="alert" tabIndex={-1} className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <p className="text-xs leading-relaxed text-zinc-500">{service?.active === false ? "This schedule is paused. Saving changes will keep it paused. " : ""}Existing services and attendance history are kept.</p>
        </div>

        <footer className="shrink-0 border-t border-zinc-200 bg-zinc-50/70 px-5 pb-5 pt-3 sm:px-6">
          <div className="mb-2 flex min-h-12 items-center justify-between gap-3">
            <p id={`${id}-discard-message`} className={`text-sm text-amber-900 ${confirmDiscard ? "visible" : "invisible"}`}>Discard your unsaved changes?</p>
            <button ref={discardRef} type="button" disabled={!confirmDiscard} aria-describedby={`${id}-discard-message`} onClick={() => dialogRef.current?.close()} className={`min-h-12 shrink-0 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 ${confirmDiscard ? "visible" : "invisible"}`}>Discard</button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-end">
            <button type="button" disabled={pending} onClick={() => {
              if (confirmDiscard) { setConfirmDiscard(false); dialogRef.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus(); }
              else requestDismiss();
            }} className={`${secondaryButton} min-w-0 sm:min-w-28`}>{confirmDiscard ? "Keep editing" : "Cancel"}</button>
            <button type="submit" disabled={pending || confirmDiscard} className="inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-50 sm:min-w-32">
              {pending && <LoaderCircle size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
              {pending ? "Saving…" : service ? "Save changes" : "Add service"}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
