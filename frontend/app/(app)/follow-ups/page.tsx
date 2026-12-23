import PageHeader from "../_components/ui/PageHeader";
import { getProfile } from "@/app/lib/auth";
import { getFollowUpList } from "@/app/lib/follow-ups";
import FollowUpListContent from "./_components/FollowUpListContent";

type Props = {
  searchParams: Promise<{ category?: string; search?: string }>;
};

export default async function FollowUpsPage({ searchParams }: Props) {
  const params = await searchParams;
  const profile = await getProfile();
  const category =
    params.category === "first_timers" || params.category === "absent"
      ? params.category
      : undefined;
  const search = params.search ?? undefined;

  const items = profile ? await getFollowUpList(profile, { category, search }) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="People" title="Follow-ups" description="Stay connected with new guests and members who have been away." />

      <FollowUpListContent initialItems={items} />
    </div>
  );
}

export const metadata = { title: "Follow-ups | Church Attendance" };
