"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  useMemo,
} from "react";
import { resolveServiceId } from "@/app/lib/service-selection";

export type ServiceOption = {
  id: string;
  name: string;
  date?: string;
  hostZoneId?: string | null;
  time?: string;
};

const storageKey = "ca_selected_service";
const changeEvent = "ca-service-selected";
const memorySelections = new Map<string, string>();
function readSelection(day: string) {
  try { return sessionStorage.getItem(`${storageKey}:${day}`) ?? memorySelections.get(day) ?? ""; }
  catch { return memorySelections.get(day) ?? ""; }
}
function subscribeSelection(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(changeEvent, callback); window.removeEventListener("storage", callback); };
}
function writeSelection(id: string, day: string) {
  memorySelections.set(day, id);
  try { sessionStorage.setItem(`${storageKey}:${day}`, id); } catch { /* Keep in memory when storage is unavailable. */ }
  window.dispatchEvent(new Event(changeEvent));
}
const serverSelection = () => "";

type SelectedServiceState = {
  selectedServiceId: string;
  setSelectedServiceId: (id: string) => void;
  selectedService: ServiceOption | null;
  options: ServiceOption[];
};

const SelectedServiceContext = createContext<SelectedServiceState | null>(null);

type SelectedServiceProviderProps = Readonly<{
  children: React.ReactNode;
  /** Server-authorized services (today, or this week for admins). */
  initialOptions?: ServiceOption[] | null;
  /** Event id to auto-select (e.g. preferred service for today's weekday). */
  initialSelectedId?: string | null;
  selectionDay: string;
}>;

export function SelectedServiceProvider({
  children,
  initialOptions,
  initialSelectedId,
  selectionDay,
}: SelectedServiceProviderProps) {
  const options = useMemo(() => initialOptions ?? [], [initialOptions]);
  const readTodaySelection = useCallback(() => readSelection(selectionDay), [selectionDay]);
  const setSelectedServiceId = useCallback((id: string) => writeSelection(id, selectionDay), [selectionDay]);
  const remembered = useSyncExternalStore(subscribeSelection, readTodaySelection, serverSelection);
  const resolvedSelectedId = resolveServiceId(options, remembered, initialSelectedId);

  const selectedService = useMemo(() => {
    return options.find((o) => o.id === resolvedSelectedId) ?? options[0] ?? null;
  }, [options, resolvedSelectedId]);

  const value = useMemo<SelectedServiceState>(() => {
    return {
      selectedServiceId: resolvedSelectedId,
      setSelectedServiceId,
      selectedService,
      options,
    };
  }, [resolvedSelectedId, selectedService, options, setSelectedServiceId]);

  return (
    <SelectedServiceContext.Provider value={value}>
      {children}
    </SelectedServiceContext.Provider>
  );
}

export function useSelectedService() {
  const ctx = useContext(SelectedServiceContext);
  if (!ctx) throw new Error("useSelectedService must be used within provider");
  return ctx;
}
