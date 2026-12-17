import { CalendarCheck2, Users, ClipboardCheck } from "lucide-react";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="auth-content flex min-h-dvh items-center justify-center bg-background p-4 sm:p-8">
    <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-xl shadow-zinc-200/40 lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-[var(--nav-background)] p-10 text-white lg:flex">
        <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-zinc-200">COC Ikeja</p><h2 className="mt-8 max-w-sm text-3xl font-semibold leading-tight tracking-tight">A connected church starts with knowing who’s here.</h2><p className="mt-5 text-sm leading-relaxed text-slate-300">Your shared workspace for attendance, people, and thoughtful follow-up.</p></div>
        <ul role="list" className="mt-12 space-y-5">{[{ icon: CalendarCheck2, text: "Plan services and record attendance" }, { icon: Users, text: "Keep member and guest details together" }, { icon: ClipboardCheck, text: "Turn attendance into useful insights" }].map((item) => <li key={item.text} className="flex items-center gap-3 text-sm text-slate-200"><span className="rounded-lg bg-white/10 p-2"><item.icon size={18} aria-hidden="true" /></span>{item.text}</li>)}</ul>
        <p className="mt-14 text-xs text-slate-300">Church attendance workspace</p>
      </aside>
      <div className="flex items-center justify-center px-5 py-10 sm:px-10 sm:py-12">{children}</div>
    </div>
  </div>;
}
