"use client";
import Link from "next/link";
import { CircleAlert, RotateCcw } from "lucide-react";

export default function WorkspaceError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="surface mx-auto flex max-w-lg flex-col items-center px-6 py-12 text-center"><span className="mb-5 rounded-2xl bg-zinc-100 p-4"><CircleAlert size={28} aria-hidden="true" /></span><h1 className="text-2xl font-semibold">This page couldn’t load</h1><p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-500">Please try again. If the problem continues, check your connection or contact your administrator.</p><div className="mt-6 flex flex-wrap justify-center gap-3"><button type="button" onClick={reset} className="ui-button ui-button-primary"><RotateCcw size={16} aria-hidden="true" />Try again</button><Link href="/dashboard" className="ui-button ui-button-secondary">Go to dashboard</Link></div></div>;
}
