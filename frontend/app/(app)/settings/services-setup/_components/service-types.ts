import type { EventCategory } from "@/app/lib/events";

export type RecurringService = {
  id: string;
  name: string;
  category: EventCategory;
  weekdays: number[];
  active: boolean;
  perZone: boolean;
};

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const SERVICE_CATEGORIES: Record<EventCategory, string> = {
  church_service: "Church service",
  seminar: "Seminar",
  lecture: "Lecture",
  other: "Other",
};

export function scheduleDescription(weekdays: number[]): string {
  const unique = [...new Set(weekdays)].sort();
  if (unique.length === 7) return "Every day";
  if (unique.length === 1) return `Every ${WEEKDAYS[unique[0]]}`;
  return unique.map((day) => WEEKDAYS[day]).join(", ");
}
