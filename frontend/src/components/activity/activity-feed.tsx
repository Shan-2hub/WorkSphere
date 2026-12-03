"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { activityService, type ActivityRecord } from "@/features/activity/activity.service";
import { useWorkspace } from "@/features/workspace/workspace-context";
import { WORKSPACE_ACTIVITY_CHANGED } from "@/lib/events/workspace-events";

interface ActivityFeedProps {
  limit?: number;
  compact?: boolean;
}

function getActivitySummary(activity: ActivityRecord): string {
  if (!activity.metadata || typeof activity.metadata !== "object") {
    return "No additional details were recorded for this action.";
  }

  const metadata = activity.metadata as Record<string, unknown>;
  const details: string[] = [];

  for (const key of ["name", "title", "email", "role"] as const) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) {
      const label = key === "email" ? "Invitee" : key;
      details.push(`${label}: ${value}`);
    }
  }

  for (const key of ["updatedFields", "changedFields"] as const) {
    const fields = metadata[key];
    if (Array.isArray(fields) && fields.every((field) => typeof field === "string")) {
      details.push(`Changed: ${fields.join(", ")}`);
    }
  }

  if (typeof metadata.memberUserId === "string") {
    details.push(`Member ID: ${metadata.memberUserId}`);
  }
  if (typeof metadata.projectId === "string") {
    details.push(`Project ID: ${metadata.projectId}`);
  }
  if (typeof metadata.taskId === "string") {
    details.push(`Task ID: ${metadata.taskId}`);
  }

  return details.length > 0
    ? details.join(" · ")
    : "No additional details were recorded for this action.";
}

function formatLabel(value: string): string {
  return value.replace(/_/g, " ").toLowerCase();
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleString();
}

export default function ActivityFeed({
  limit = 20,
  compact = false,
}: ActivityFeedProps) {
  const { activeOrganizationId, organizationsLoading, search } = useWorkspace();

  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [selectedActivity, setSelectedActivity] =
    useState<ActivityRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const query = search.trim().toLowerCase();
  const filteredActivities = activities.filter((activity) =>
    `${activity.action} ${activity.entityType} ${activity.entityId} ${
      activity.actor?.name ?? ""
    } ${activity.actor?.email ?? ""} ${JSON.stringify(activity.metadata ?? {})}`
      .toLowerCase()
      .includes(query),
  );

  useEffect(() => {
    if (organizationsLoading || !activeOrganizationId) return;

    let cancelled = false;

    async function loadActivity() {
      setLoading(true);
      setError(null);

      try {
        const records = await activityService.getOrganizationActivity(
          activeOrganizationId!,
          limit,
        );

        if (!cancelled) {
          setActivities(records);
          const activityId = new URLSearchParams(window.location.search).get(
            "activityId",
          );
          const selected = records.find((record) => record.id === activityId);
          if (selected) setSelectedActivity(selected);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load activity",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadActivity();
    window.addEventListener(WORKSPACE_ACTIVITY_CHANGED, loadActivity);

    return () => {
      cancelled = true;
      window.removeEventListener(WORKSPACE_ACTIVITY_CHANGED, loadActivity);
    };
  }, [activeOrganizationId, organizationsLoading, limit]);

  if (organizationsLoading) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Loading activity...
      </p>
    );
  }

  if (!activeOrganizationId) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Select a workspace to view activity.
      </p>
    );
  }

  if (loading) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Loading activity...
      </p>
    );
  }

  if (error) {
    return (
      <p className="py-8 text-center text-sm text-red-500">
        {error}
      </p>
    );
  }

  if (activities.length === 0 || filteredActivities.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        {activities.length === 0
          ? "No workspace activity recorded yet."
          : "No activity matches your search."}
      </p>
    );
  }

  return (
    <>
      <div className={compact ? "space-y-5" : "space-y-6"}>
        {filteredActivities.map((activity) => {
          const actor =
            activity.actor?.name ||
            activity.actor?.email ||
            "Unknown user";

          return (
            <button
              key={activity.id}
              type="button"
              onClick={() => setSelectedActivity(activity)}
              className="flex w-full gap-3 rounded-lg text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              aria-label={`View details: ${actor} ${formatLabel(activity.action)} ${formatLabel(activity.entityType)}`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                {actor.charAt(0).toUpperCase()}
              </span>

              <span className="min-w-0">
                <span className="block text-sm leading-5">
                  <span className="font-semibold">{actor}</span>{" "}
                  <span className="text-slate-500">
                    {formatLabel(activity.action)}
                  </span>{" "}
                  <span className="font-medium">
                    {formatLabel(activity.entityType)}
                  </span>
                </span>

                <span className="mt-1 block text-xs text-slate-400">
                  {formatDate(activity.createdAt)}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  {getActivitySummary(activity)}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {selectedActivity && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedActivity(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="activity-details-title"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-indigo-600">
                  Activity details
                </p>
                <h2
                  id="activity-details-title"
                  className="mt-1 text-lg font-semibold text-slate-900"
                >
                  {formatLabel(selectedActivity.action)}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close activity details"
                onClick={() => setSelectedActivity(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-xs text-slate-400">Actor</dt>
                <dd className="mt-1 font-medium text-slate-800">
                  {selectedActivity.actor?.name ||
                    selectedActivity.actor?.email ||
                    "Unknown user"}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs text-slate-400">Entity type</dt>
                  <dd className="mt-1 font-medium text-slate-800">
                    {formatLabel(selectedActivity.entityType)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Recorded at</dt>
                  <dd className="mt-1 text-slate-700">
                    {formatDate(selectedActivity.createdAt)}
                  </dd>
                </div>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Entity ID</dt>
                <dd className="mt-1 break-all font-mono text-xs text-slate-700">
                  {selectedActivity.entityId}
                </dd>
              </div>
              {selectedActivity.metadata != null && (
                <div>
                  <dt className="text-xs text-slate-400">Details</dt>
                  <dd className="mt-1 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                    {getActivitySummary(selectedActivity)}
                  </dd>
                </div>
              )}
              {selectedActivity.metadata == null && (
                <div>
                  <dt className="text-xs text-slate-400">Details</dt>
                  <dd className="mt-1 text-slate-700">
                    {getActivitySummary(selectedActivity)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </>
  );
}