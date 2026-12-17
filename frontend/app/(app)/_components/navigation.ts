import { LayoutDashboard, CalendarDays, UserCheck, UserPlus, Users, ClipboardList, Upload, ChartNoAxesCombined, FileText, BellRing, Settings, ShieldCheck } from "lucide-react";

export const navigationGroups = [
  { label: "Workspace", items: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/services/today", label: "Services", icon: CalendarDays },
    { href: "/check-in", label: "Check-in", icon: UserCheck },
  ] },
  { label: "People", items: [
    { href: "/members", label: "Members", icon: Users },
    { href: "/people/new", label: "Add a person", icon: UserPlus },
    { href: "/follow-ups", label: "Follow-ups", icon: BellRing },
  ] },
  { label: "Insights", items: [
    { href: "/attendance-log", label: "Attendance log", icon: ClipboardList },
    { href: "/analytics", label: "Analytics", icon: ChartNoAxesCombined },
    { href: "/reports", label: "Reports", icon: FileText },
    { href: "/import-export", label: "Import & export", icon: Upload },
  ] },
  { label: "Administration", adminOnly: true, items: [
    { href: "/settings", label: "Settings", icon: Settings },
    { href: "/settings/users", label: "User management", icon: ShieldCheck },
  ] },
];

export function isNavigationActive(pathname: string, href: string) {
  if (href === "/settings") return pathname === "/settings" || (pathname.startsWith("/settings/") && !pathname.startsWith("/settings/users"));
  if (href === "/members") return pathname === href || (pathname.startsWith("/people/") && !pathname.startsWith("/people/new"));
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function pageContext(pathname: string) {
  if (pathname.startsWith("/settings/")) return { group: "Administration", title: "Settings" };
  for (const group of navigationGroups) {
    const item = group.items.find((item) => isNavigationActive(pathname, item.href));
    if (item) return { group: group.label, title: item.label };
  }
  return { group: "People", title: "Person profile" };
}
