import PageHeader from "../_components/ui/PageHeader";
import { churchDate, shiftDate } from "@/app/lib/church-date";
import { getProfile } from "@/app/lib/auth";
import {
  getWeeklyAttendanceReport,
  getMonthlyGrowthReport,
  getDepartmentalReport,
} from "@/app/lib/reports";
import ReportsContent from "./_components/ReportsContent";

function getWeekStart(d: Date): string {
  const day = d.getUTCDay();
  const diff = d.getUTCDate() - day;
  const monday = new Date(d);
  monday.setUTCDate(diff);
  return monday.toISOString().slice(0, 10);
}

type Props = {
  searchParams: Promise<{
    weeklyWeek?: string;
    monthlyMonth?: string;
    deptFrom?: string;
    deptTo?: string;
  }>;
};

export default async function ReportsPage({ searchParams }: Props) {
  const params = await searchParams;
  const profile = await getProfile();

  const defaultWeekStart = getWeekStart(new Date(`${churchDate()}T12:00:00Z`));
  const defaultMonth = churchDate().slice(0, 7);
  const today = churchDate();
  const defaultDeptFrom = shiftDate(churchDate(), -30);

  const weeklyWeek = params.weeklyWeek ?? defaultWeekStart;
  const monthlyMonth = params.monthlyMonth ?? defaultMonth;
  const deptFrom = params.deptFrom ?? defaultDeptFrom;
  const deptTo = params.deptTo ?? today;

  const [weeklyData, monthlyData, departmentalData] = profile
    ? await Promise.all([
        getWeeklyAttendanceReport(profile, weeklyWeek),
        getMonthlyGrowthReport(profile, monthlyMonth),
        getDepartmentalReport(profile, deptFrom, deptTo),
      ])
    : [[], [], []];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Insights" title="Reports" description="Generate clear summaries for church leadership." />

      <ReportsContent
        weeklyWeek={weeklyWeek}
        monthlyMonth={monthlyMonth}
        deptFrom={deptFrom}
        deptTo={deptTo}
        defaultWeekStart={defaultWeekStart}
        defaultMonth={defaultMonth}
        defaultDeptFrom={defaultDeptFrom}
        today={today}
        weeklyData={weeklyData}
        monthlyData={monthlyData}
        departmentalData={departmentalData}
      />
    </div>
  );
}

export const metadata = { title: "Reports | Church Attendance" };
