"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import { usePathname } from "next/navigation";
import { LayoutDashboard, UserCheck, Users, Menu, X } from "lucide-react";
import SideNav from "./SideNav";
import LogoutButton from "./LogoutButton";
import { isNavigationActive } from "./navigation";

const items = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/check-in", label: "Check-in", icon: UserCheck },
  { href: "/members", label: "People", icon: Users },
];

export default function MobileNav({ role, churchName }: { role: string; churchName: string }) {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  const pressedOutside = useRef(false);
  function outside(event: { clientX: number; clientY: number }) {
    const bounds = dialogRef.current?.getBoundingClientRect();
    return bounds && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom);
  }
  const moreActive = !items.some((item) => isNavigationActive(pathname, item.href));
  return <>
    <nav className="mobile-bottom-nav" aria-label="Quick navigation">
      {items.map((item) => <Link key={item.href} href={item.href} aria-current={isNavigationActive(pathname, item.href) ? "page" : undefined}>
        <item.icon aria-hidden="true" size={21} /><span>{item.label}</span>
      </Link>)}
      <button type="button" aria-haspopup="dialog" aria-controls={id} className={moreActive ? "is-active" : ""} onClick={() => dialogRef.current?.showModal()}><Menu aria-hidden="true" size={21} /><span>More</span></button>
    </nav>
    <dialog ref={dialogRef} id={id} className="mobile-navigation-dialog"
      onPointerDown={(event) => { if (!("closedBy" in HTMLDialogElement.prototype)) pressedOutside.current = !!outside(event); }}
      onPointerUp={(event) => { if (!("closedBy" in HTMLDialogElement.prototype) && pressedOutside.current && outside(event)) dialogRef.current?.close(); pressedOutside.current = false; }}
      aria-labelledby={`${id}-title`} {...{ closedby: "any" }}>
      <header className="flex items-start justify-between gap-4 border-b border-zinc-200 p-5">
        <div><h1 id={`${id}-title`} className="text-xl font-semibold">All pages</h1><p className="mt-1 text-sm text-zinc-500">{churchName}</p></div>
        <button type="button" autoFocus aria-label="Close navigation" className="ui-icon-button" onClick={() => dialogRef.current?.close()}><X size={20} aria-hidden="true" /></button>
      </header>
      <div className="overflow-y-auto p-3"><SideNav role={role} variant="mobile" onNavigate={() => dialogRef.current?.close()} /></div>
      <footer className="border-t border-zinc-200 p-3"><LogoutButton /></footer>
    </dialog>
  </>;
}
