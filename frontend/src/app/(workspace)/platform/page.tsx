"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  platformService,
  type PlatformOverview,
} from "@/features/platform/platform.service";
import { useWorkspace } from "@/features/workspace/workspace-context";

const metrics: Array<{ key: keyof PlatformOverview; label: string }> = [
  { key: "users", label: "Users" },
  { key: "organizations", label: "Organizations" },
  { key: "projects", label: "Projects" },
  { key: "tasks", label: "Tasks" },
];

export default function PlatformPage() {
  const router = useRouter();
  const { currentUser } = useWorkspace();
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser.platformRole !== "ADMIN") {
      router.replace("/dashboard");
      return;
    }

    let active = true;

    async function loadOverview() {
      try {
        const data = await platformService.getOverview();
        if (active) setOverview(data);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load platform overview",
          );
        }
      }
    }

    void loadOverview();
    return () => {
      active = false;
    };
  }, [currentUser.platformRole, router]);

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header>
        <p className="text-sm font-medium text-indigo-600">Platform Admin</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Platform overview
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Aggregate service totals only. Organization data access still requires
          membership in each organization.
        </p>
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div
            key={metric.key}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-sm text-slate-500">{metric.label}</p>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {overview?.[metric.key] ?? "—"}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
