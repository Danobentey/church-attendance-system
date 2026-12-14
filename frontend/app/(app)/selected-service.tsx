"use client";

import {
  createContext,
  useContext,
  useSyncExternalStore,
  useMemo,
} from "react";
import { resolveServiceId } from "@/app/lib/service-selection";

export type ServiceOption = {
  id: string;
  name: string;
  time?: string;
};

const storageKey = "ca_selected_service";
const changeEvent = "ca-service-selected";
let memorySelection = "";
function readSelection() {
  try { return sessionStorage.getItem(storageKey) ?? memorySelection; }
  catch { return memorySelection; }
}
function subscribeSelection(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(changeEvent, callback); window.removeEventListener("storage", callback); };
}
function setSelectedServiceId(id: string) {
  memorySelection = id;
  try { sessionStorage.setItem(storageKey, id); } catch { /* Keep in memory when storage is unavailable. */ }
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
  /** Today's events from the server; when set, these are shown instead of static options. */
  initialOptions?: ServiceOption[] | null;
  /** Event id to auto-select (e.g. preferred service for today's weekday). */
  initialSelectedId?: string | null;
}>;

export function SelectedServiceProvider({
  children,
  initialOptions,
  initialSelectedId,
}: SelectedServiceProviderProps) {
  const options = useMemo(() => initialOptions ?? [], [initialOptions]);
  const remembered = useSyncExternalStore(subscribeSelection, readSelection, serverSelection);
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
  }, [resolvedSelectedId, selectedService, options]);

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
