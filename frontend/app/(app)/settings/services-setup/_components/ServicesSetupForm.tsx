"use client";

import PageHeader, { primaryButton as uiPrimaryButton, secondaryButton as uiSecondaryButton } from "../../../_components/ui/PageHeader";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, Check, CheckCircle2, CircleAlert, Clock3, LoaderCircle, Pause, Pencil, Play, Plus, Star, X } from "lucide-react";
import { saveRecurringService, setDefaultService } from "@/app/lib/service-actions";
import ServiceScheduleDialog from "./ServiceScheduleDialog";
import { SERVICE_CATEGORIES, scheduleDescription, type RecurringService } from "./service-types";

type Props = {
  services: RecurringService[];
  defaultServiceId: string | null;
  canManage: boolean;
};
type ActionResult = { ok: true } | { ok: false; error: string };

const secondaryButton = uiSecondaryButton;
const primaryButton = uiPrimaryButton;

export default function ServicesSetupForm({ services, defaultServiceId, canManage }: Props) {
  const router = useRouter();
  const [editor, setEditor] = useState<RecurringService | "new" | null>(null);
  const [pending, setPending] = useState<{ id: string; action: "default" | "toggle" } | null>(null);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const activeCount = services.filter((service) => service.active).length;

  async function run(id: string, action: "default" | "toggle", callback: () => Promise<ActionResult>, success: string) {
    if (pending) return;
    setPending({ id, action });
    setNotice(null);
    try {
      const result = await callback();
      setNotice({ message: result.ok ? success : result.error, error: !result.ok });
      if (result.ok) router.refresh();
    } catch {
      setNotice({ message: "We couldn’t update the service. Please try again.", error: true });
    } finally {
      setPending(null);
    }
  }

  function openEditor(service: RecurringService | "new") {
    setNotice(null);
    setEditor(service);
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Settings" title="Services Setup" description="Set the days each service repeats and choose your default." actions={<><Link href="/settings" className={secondaryButton}><ArrowLeft size={16} aria-hidden="true" />Back</Link>{canManage && <button type="button" disabled={!!pending} aria-haspopup="dialog" onClick={() => openEditor("new")} className={primaryButton}><Plus size={17} aria-hidden="true" />Add service</button>}</>} />

      {notice && (
        <div role={notice.error ? "alert" : "status"} className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${notice.error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}>
          {notice.error ? <CircleAlert size={18} aria-hidden="true" className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0" />}
          <p className="min-w-0 flex-1 self-center break-words">{notice.message}</p>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message" className="-my-2 -mr-1 inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"><X size={17} aria-hidden="true" /></button>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm" aria-labelledby="recurring-services-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="recurring-services-title" className="text-sm font-semibold text-zinc-900">Recurring services</h2>
            <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600">{services.length}</span>
          </div>
          <p className="text-xs text-zinc-500">{activeCount} active{services.length > activeCount ? ` · ${services.length - activeCount} paused` : ""}</p>
        </div>

        {services.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-14 text-center">
            <div className="mb-4 rounded-2xl bg-zinc-100 p-4 text-zinc-500"><CalendarDays size={25} aria-hidden="true" /></div>
            <h3 className="font-semibold text-zinc-900">Plan your first service</h3>
            <p className="mb-5 mt-2 max-w-sm text-sm leading-relaxed text-zinc-500">{canManage ? "Add a service and choose the days it repeats. You can change its schedule at any time." : "Your administrator can add recurring services here."}</p>
            {canManage && <button type="button" aria-haspopup="dialog" onClick={() => openEditor("new")} className={primaryButton}><Plus size={17} aria-hidden="true" />Add service</button>}
          </div>
        ) : (
          <ul role="list" className="divide-y divide-zinc-100">
            {services.map((service) => {
              const isDefault = defaultServiceId === service.id;
              const busyDefault = pending?.id === service.id && pending.action === "default";
              const busyToggle = pending?.id === service.id && pending.action === "toggle";
              return (
                <li key={service.id} className={`p-4 sm:p-5 ${!service.active ? "bg-zinc-50/60" : ""}`} aria-busy={pending?.id === service.id || undefined}>
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className={`mt-0.5 hidden rounded-xl p-2.5 sm:block ${service.active ? "bg-zinc-100 text-zinc-600" : "bg-zinc-100 text-zinc-400"}`}><CalendarDays size={19} aria-hidden="true" /></div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                          <h3 className="break-words font-semibold text-zinc-900 [overflow-wrap:anywhere]">{service.name}</h3>
                          {isDefault && <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"><Star size={11} aria-hidden="true" />Default</span>}
                          {!service.active && <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"><Pause size={10} aria-hidden="true" />Paused</span>}
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">{scheduleDescription(service.weekdays)}</p>
                        <p className="mt-1 text-xs text-zinc-500">{SERVICE_CATEGORIES[service.category]}{service.perZone ? " · Separate meeting per zone" : ""}</p>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-3 sm:gap-2 lg:shrink-0 lg:border-0 lg:pt-0" role="group" aria-label={`Actions for ${service.name}`}>
                        <button type="button" className={secondaryButton} disabled={!!pending} aria-haspopup="dialog" onClick={() => openEditor(service)}><Pencil size={14} aria-hidden="true" />Edit<span className="sr-only"> {service.name}</span></button>
                        {service.active && !isDefault && <button type="button" className="inline-flex min-h-12 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50" disabled={!!pending} onClick={() => run(service.id, "default", () => setDefaultService(service.id), `${service.name} is now the default service.`)}>
                          {busyDefault ? <LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <Star size={14} aria-hidden="true" />}Set default<span className="sr-only"> for {service.name}</span>
                        </button>}
                        {isDefault && <span className="inline-flex min-h-12 items-center gap-1.5 px-3 text-xs font-medium text-emerald-800"><Check size={14} aria-hidden="true" />Default service</span>}
                        <button type="button" className="inline-flex min-h-12 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50" disabled={!!pending} onClick={() => run(service.id, "toggle", () => saveRecurringService({ ...service, active: !service.active }), service.active ? `${service.name} paused. Existing services and attendance are kept.` : `${service.name} resumed.`)}>
                          {busyToggle ? <LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : service.active ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}{service.active ? "Pause" : "Resume"}<span className="sr-only"> {service.name}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="flex items-start gap-2.5 px-1 text-xs leading-relaxed text-zinc-500">
        <Clock3 size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
        <p>Schedules follow Lagos time (WAT). Editing or pausing a schedule keeps existing services and attendance history.</p>
      </div>

      {editor && <ServiceScheduleDialog key={editor === "new" ? "new" : editor.id} service={editor === "new" ? null : editor} onClose={() => setEditor(null)} onSaved={(message) => {
        setNotice({ message, error: false });
        router.refresh();
      }} />}
    </div>
  );
}
