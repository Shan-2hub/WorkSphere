import ActivityFeed from "@/components/activity/activity-feed";

export const instant = false;

export default function ActivityPage() {
  return (
    <div className="mx-auto max-w-[1440px] p-5 md:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Activity</h1>
        <p className="mt-1 text-sm text-slate-500">
          Recent actions recorded across your workspace.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
        <ActivityFeed limit={50} />
      </section>
    </div>
  );
}