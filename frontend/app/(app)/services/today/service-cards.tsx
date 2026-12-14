"use client";

import { CalendarDays, ArrowRight, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useSelectedService } from "../../selected-service";

export default function ServiceCards() {
  const router = useRouter();
  const { options, setSelectedServiceId, selectedServiceId } =
    useSelectedService();

  if (options.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-300 px-4 py-8 text-center">
        <p className="text-sm text-zinc-500">No services scheduled for today.</p>
        <p className="mt-1 text-xs text-zinc-400">
          Add recurring services in{" "}
          <button
            type="button"
            onClick={() => router.push("/settings/services-setup")}
            className="underline underline-offset-2 hover:text-zinc-600"
          >
            Services Setup
          </button>{" "}
          to create them on their scheduled days.
        </p>
      </div>
    );
  }

  return <ul role="list" className="grid gap-3 lg:grid-cols-2">
    {options.map((service) => <li key={service.id} className={`rounded-xl border p-5 ${selectedServiceId === service.id ? "border-zinc-800 bg-zinc-50" : "border-zinc-200 bg-white"}`}>
      <div className="mb-5 flex items-start gap-3"><span className="rounded-xl bg-zinc-100 p-2.5 text-zinc-600"><CalendarDays size={20} aria-hidden="true" /></span><div className="min-w-0"><h2 className="break-words text-base font-semibold">{service.name}</h2><p className="mt-1 text-xs text-zinc-500">{service.time ? `Starts at ${service.time}` : "Available for today’s attendance"}</p></div></div>
      <div className="flex flex-wrap items-center justify-between gap-3">{selectedServiceId === service.id ? <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600"><CheckCircle2 size={14} aria-hidden="true" />Selected service</span> : <span className="text-xs text-zinc-500">Ready to select</span>}<button type="button" className="ui-button ui-button-primary" onClick={() => { setSelectedServiceId(service.id); router.push("/check-in"); }}>Check in<ArrowRight size={15} aria-hidden="true" /><span className="sr-only"> for {service.name}</span></button></div>
    </li>)}
  </ul>;
}
