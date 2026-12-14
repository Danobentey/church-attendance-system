import type { WeekBar, FirstTimersVsReturningBar } from "@/app/lib/analytics";

export default function AnalyticsCharts({ overTime, firstTimersVsReturning }: { overTime: WeekBar[]; firstTimersVsReturning: FirstTimersVsReturningBar[] }) {
  const attendance = overTime.slice(-14);
  const people = firstTimersVsReturning.slice(-14);
  const maximum = Math.max(1, ...attendance.map((item) => item.total));
  const peopleMaximum = Math.max(1, ...people.map((item) => item.members + item.guests));
  return <div className="grid gap-5 xl:grid-cols-2">
    <figure className="surface p-5 sm:p-6">
      <figcaption><h2 className="text-base font-semibold">Attendance over time</h2><p className="mt-1 text-xs text-zinc-500">Daily attendance for the latest 14 recorded dates.</p></figcaption>
      {!attendance.length ? <p className="my-6 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-14 text-center text-sm text-zinc-500">No attendance in this period.</p> : <>
        <div aria-hidden="true" className="mt-6 flex h-48 items-end gap-2 border-b border-zinc-200 pb-1">{attendance.map((item) => <div key={item.label} className="flex h-full min-w-0 flex-1 flex-col justify-end">
          <div className="flex min-h-0 flex-1 items-end"><div className="w-full rounded-t-md bg-accent" style={{ height: `${item.total / maximum * 100}%`, minHeight: item.total ? 4 : 0 }} /></div>
          <span className="mt-2 block truncate text-center text-[9px] text-zinc-500">{item.label.slice(5)}</span>
        </div>)}</div>
        <details className="mt-4"><summary className="cursor-pointer rounded-md py-2 text-xs font-medium text-accent">View attendance data</summary><div className="table-scroll mt-2" tabIndex={0} role="region" aria-label="Attendance chart data"><table className="data-table"><caption className="sr-only">Attendance over time</caption><thead><tr><th scope="col">Date</th><th scope="col">Attendance</th></tr></thead><tbody>{attendance.map((item) => <tr key={item.label}><td>{item.label}</td><td>{item.total}</td></tr>)}</tbody></table></div></details>
      </>}
    </figure>
    <figure className="surface p-5 sm:p-6">
      <figcaption><h2 className="text-base font-semibold">Members & guests</h2><p className="mt-1 text-xs text-zinc-500">See who is attending across the same dates.</p></figcaption>
      {!people.length ? <p className="my-6 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-14 text-center text-sm text-zinc-500">No attendance in this period.</p> : <>
        <div aria-hidden="true" className="mt-6 flex h-48 items-end gap-2 border-b border-zinc-200 pb-1">{people.map((item) => {
          const total = item.members + item.guests;
          return <div key={item.label} className="flex h-full min-w-0 flex-1 flex-col justify-end"><div className="flex min-h-0 flex-1 items-end"><div className="flex w-full flex-col-reverse overflow-hidden rounded-t-md" style={{ height: `${total / peopleMaximum * 100}%`, minHeight: total ? 4 : 0 }}><div className="bg-zinc-800" style={{ height: `${total ? item.members / total * 100 : 0}%` }} /><div className="bg-[#85858d]" style={{ height: `${total ? item.guests / total * 100 : 0}%` }} /></div></div><span className="mt-2 truncate text-center text-[9px] text-zinc-500">{item.label.slice(5)}</span></div>;
        })}</div>
        <div className="mt-3 flex gap-5 text-xs text-zinc-600"><span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-zinc-800" aria-hidden="true" />Members</span><span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-[#85858d]" aria-hidden="true" />Guests</span></div>
        <details className="mt-2"><summary className="cursor-pointer rounded-md py-2 text-xs font-medium text-accent">View member and guest data</summary><div className="table-scroll mt-2" tabIndex={0} role="region" aria-label="Members and guests chart data"><table className="data-table"><caption className="sr-only">Members and guests over time</caption><thead><tr><th scope="col">Date</th><th scope="col">Members</th><th scope="col">Guests</th></tr></thead><tbody>{people.map((item) => <tr key={item.label}><td>{item.label}</td><td>{item.members}</td><td>{item.guests}</td></tr>)}</tbody></table></div></details>
      </>}
    </figure>
  </div>;
}
