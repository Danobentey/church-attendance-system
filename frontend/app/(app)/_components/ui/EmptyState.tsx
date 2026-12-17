import { Inbox } from "lucide-react";
import type { ReactNode } from "react";

export default function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="empty-state">
    <div className="empty-state-icon"><Inbox aria-hidden="true" size={24} /></div>
    <h3 className="text-base font-semibold text-zinc-900">{title}</h3>
    <p className="mt-1 max-w-sm text-sm leading-relaxed text-zinc-500">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>;
}
