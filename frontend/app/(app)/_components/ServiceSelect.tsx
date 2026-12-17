"use client";
import { useSelectedService } from "../selected-service";
import { CalendarDays } from "lucide-react";

export default function ServiceSelect() {
  const { options, selectedServiceId, setSelectedServiceId } = useSelectedService();
  return <div className="flex min-w-0 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-2.5 sm:px-3">
    <CalendarDays size={16} aria-hidden="true" className="hidden shrink-0 text-accent sm:block" />
    <select id="current-service" value={selectedServiceId || ""} onChange={(event) => setSelectedServiceId(event.target.value)} className="min-h-11 w-full min-w-0 max-w-44 truncate bg-transparent pr-1 text-sm text-zinc-800 sm:max-w-56" aria-label="Selected attendance service">
      {!options.length ? <option value="">No eligible service</option> : options.map((option) => <option key={option.id} value={option.id}>{option.name}{option.date ? ` · ${option.date}` : ""}{option.time ? ` (${option.time})` : ""}</option>)}
    </select>
  </div>;
}
