"use client";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { pageContext } from "./navigation";

export default function HeaderContext() {
  const context = pageContext(usePathname());
  return <div className="hidden min-w-0 items-center gap-2 text-xs lg:flex"><span className="text-zinc-500">{context.group}</span><ChevronRight size={13} aria-hidden="true" className="text-zinc-400" /><span className="truncate font-medium text-zinc-700">{context.title}</span></div>;
}
