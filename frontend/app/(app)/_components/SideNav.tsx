"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigationGroups, isNavigationActive } from "./navigation";

export default function SideNav({ role, onNavigate, variant = "desktop" }: { role: string; onNavigate?: () => void; variant?: "desktop" | "mobile" }) {
  const pathname = usePathname();
  return <nav aria-label={variant === "desktop" ? "Primary" : "All pages"} className={`app-navigation app-navigation-${variant}`}>
    {navigationGroups.filter((group) => !("adminOnly" in group && group.adminOnly) || role === "admin").map((group) => <div key={group.label} className="nav-group">
      <p className="nav-group-label">{group.label}</p>
      <ul role="list" className="space-y-1">
        {group.items.map((item) => <li key={item.href}>
          <Link href={item.href} onClick={onNavigate} aria-current={isNavigationActive(pathname, item.href) ? "page" : undefined} className="nav-link">
            <item.icon size={18} aria-hidden="true" className="shrink-0" />
            <span>{item.label}</span>
            {isNavigationActive(pathname, item.href) && <span aria-hidden="true" className="nav-current-dot" />}
          </Link>
        </li>)}
      </ul>
    </div>)}
  </nav>;
}
