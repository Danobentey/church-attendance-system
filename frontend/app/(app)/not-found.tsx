import Link from "next/link";
import { SearchX } from "lucide-react";

export default function WorkspaceNotFound() {
  return <div className="surface mx-auto flex max-w-lg flex-col items-center px-6 py-12 text-center"><span className="mb-5 rounded-2xl bg-zinc-100 p-4"><SearchX size={28} aria-hidden="true" /></span><h1 className="text-2xl font-semibold">We couldn’t find that record</h1><p className="mt-3 text-sm leading-relaxed text-zinc-500">The link may be out of date, or this record may not be available to your account.</p><Link href="/members" className="ui-button ui-button-primary mt-6">Back to members</Link></div>;
}
