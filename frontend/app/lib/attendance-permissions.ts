import { churchDate, churchWeekStart } from "./church-date";

export function canRecordAttendanceOnDate(role: string, date: string, today = churchDate()): boolean {
  if (!["admin", "secretariat", "zonal_leader"].includes(role)) return false;
  if (date === today) return true;
  return role === "admin" && date >= churchWeekStart(today) && date < today;
}
