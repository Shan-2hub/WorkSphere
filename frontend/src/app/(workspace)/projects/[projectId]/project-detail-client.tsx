
"use client";

import { useEffect, useState } from "react";
import { useWorkspace } from "@/features/workspace/workspace-context";
import { projectService, type Project } from "@/features/projects/project.service";
import { taskService, type Task } from "@/features/tasks/task.service";
import MilestonesPanel from "./milestones-panel";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock3,
  FolderKanban,
  Users,
  X,
  Copy,
  Save,
  Pencil,
} from "lucide-react";
import type { ReactNode } from "react";

export default function ProjectDetailPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

const { activeOrganizationId, activeOrganization } = useWorkspace();

const [project, setProject] = useState<Project | null>(null);
const [projectOrganizationId, setProjectOrganizationId] = useState<string | null>(null);
const [tasks, setTasks] = useState<Task[]>([]);
const [tasksDataScope, setTasksDataScope] = useState<string | null>(null);
const [tasksLoadedScope, setTasksLoadedScope] = useState<string | null>(null);
const [tasksError, setTasksError] = useState<string | null>(null);
const [tasksErrorScope, setTasksErrorScope] = useState<string | null>(null);
const [loading, setLoading] = useState(true);
const [loadError, setLoadError] = useState<string | null>(null);

useEffect(() => {
  if (!activeOrganizationId || !projectId) return;

  let cancelled = false;

  async function loadProject() {
    setLoading(true);
    setLoadError(null);

    try {
      const fetchedProject = await projectService.getProject(
        activeOrganizationId!,
        projectId,
      );

      if (!cancelled) {
        setProject(fetchedProject);
        setProjectOrganizationId(activeOrganizationId);
      }
    } catch (error) {
      if (!cancelled) {
        setLoadError(
          error instanceof Error ? error.message : "Failed to load project",
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void loadProject();

  return () => {
    cancelled = true;
  };
}, [activeOrganizationId, projectId]);

useEffect(() => {
  if (!activeOrganizationId || !projectId) {
    return;
  }

  let cancelled = false;
  const scope = `${activeOrganizationId}:${projectId}`;
  void taskService
    .getAllTasks(activeOrganizationId, projectId)
    .then((projectTasks) => {
      if (!cancelled) {
        setTasks(projectTasks);
        setTasksDataScope(scope);
        setTasksLoadedScope(scope);
        setTasksError(null);
        setTasksErrorScope(scope);
      }
    })
    .catch((error: unknown) => {
      if (!cancelled) {
        setTasksError(
          error instanceof Error ? error.message : "Failed to load project tasks",
        );
        setTasksErrorScope(scope);
        setTasksLoadedScope(scope);
      }
    });

  return () => {
    cancelled = true;
  };
}, [activeOrganizationId, projectId]);

const requestedTaskScope =
  activeOrganizationId && projectId
    ? `${activeOrganizationId}:${projectId}`
    : null;
const tasksLoading =
  requestedTaskScope !== null && tasksLoadedScope !== requestedTaskScope;
const currentTasksError =
  tasksErrorScope === requestedTaskScope ? tasksError : null;
const visibleProject =
  projectOrganizationId === activeOrganizationId ? project : null;
const visibleTasks =
  requestedTaskScope !== null && tasksDataScope === requestedTaskScope
    ? tasks
    : [];
const projectName = visibleProject?.name ?? "Project";

const completedTasks = visibleTasks.filter((task) => task.status === "COMPLETED").length;
const totalTasks = visibleTasks.length;
const progress = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);
const taskMetricsUnavailable =
  tasksLoading || Boolean(currentTasksError) || !activeOrganizationId;
const canEditProject =
  activeOrganization !== null &&
  ["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(activeOrganization.role);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editStartDate, setEditStartDate] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleShare() {
    const url = window.location.href;

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this project link:", url);
    }
  }

  async function handleSave() {
  if (!visibleProject || !activeOrganizationId || !editName.trim()) return;

  try {
    const updatedProject = await projectService.updateProject(
      activeOrganizationId,
      visibleProject.id,
      {
        name: editName.trim(),
        description: editDescription.trim(),
        startDate: editStartDate || "",
        dueDate: editDueDate || "",
      }
    );

    setProject(updatedProject);
    setProjectOrganizationId(activeOrganizationId);
    setEditOpen(false);
    setSaved(true);

    window.setTimeout(() => setSaved(false), 2500);
  } catch (error) {
    window.alert(
      error instanceof Error ? error.message : "Failed to update project"
    );
  }
}

  return (
    <div className="min-h-full space-y-8 p-6 md:p-8">
      {!activeOrganizationId && (
  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
    Select an organization to view this project.
  </div>
)}

{activeOrganizationId && loading && (
  <div className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-500">
    Loading project...
  </div>
)}

{loadError && (
  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
    {loadError}
  </div>
)}
      {/* Back */}
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-gray-500 transition hover:text-gray-900 dark:hover:text-white"
      >
        <ArrowLeft size={16} />
        Back to dashboard
      </Link>

      {/* Project header */}
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
        <div>
          <div className="mb-3 flex items-center gap-2 text-sm text-gray-500">
            <FolderKanban size={16} />
            Project workspace
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
            {projectName}
          </h1>

          <p className="mt-2 text-gray-500">
            {visibleProject?.status ?? "Project"} · Project overview
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleShare}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium transition hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
          >
            <Copy size={15} />
            {copied ? "Link copied!" : "Share"}
          </button>

          {canEditProject && <button
            onClick={() => {
              setEditName(visibleProject?.name ?? "");
              setEditDescription(visibleProject?.description ?? "");
              setEditStartDate(visibleProject?.startDate?.slice(0, 10) ?? "");
              setEditDueDate(visibleProject?.dueDate?.slice(0, 10) ?? "");
              setEditOpen(true);
            }}
            disabled={!visibleProject || !canEditProject}
            className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-gray-900"
          >
            <Pencil size={15} />
            Edit project
          </button>}
        </div>
      </div>

      {saved && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-400">
          Project updated successfully.
        </div>
      )}

      {/* Progress */}
      {currentTasksError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Project task statistics could not be loaded: {currentTasksError}
        </div>
      )}
      <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-gray-900 dark:text-white">
              Project progress
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Overall project completion
            </p>
          </div>

          <span className="text-2xl font-bold text-gray-900 dark:text-white">
            {taskMetricsUnavailable ? "—" : `${progress}%`}
          </span>
        </div>

        <div className="h-3 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
          <div
            className="h-full rounded-full bg-violet-500 transition-all"
            style={{ width: `${taskMetricsUnavailable ? 0 : progress}%` }}
          />
        </div>

        <div className="mt-4 flex justify-between text-sm text-gray-500">
          <span>{taskMetricsUnavailable ? (tasksError ? "Task metrics unavailable" : "Loading tasks...") : `${completedTasks} completed`}</span>
          <span>{taskMetricsUnavailable ? "" : `${totalTasks} total tasks`}</span>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<CheckCircle2 size={20} />}
          title="Completed"
          value={taskMetricsUnavailable ? "—" : completedTasks.toString()}
          description="Tasks finished"
        />

        <StatCard
          icon={<Circle size={20} />}
          title="Total tasks"
          value={taskMetricsUnavailable ? "—" : totalTasks.toString()}
          description="Tasks in project"
        />

        <StatCard
          icon={<Users size={20} />}
          title="Team"
          value="0"
          description="No project team assigned"
        />

        <StatCard
          icon={<Clock3 size={20} />}
          title="Status"
          value={visibleProject?.status?.replace(/_/g, " ") ?? "—"}
          description="Current project status"
        />
      </div>

      {visibleProject && activeOrganizationId && (
        <MilestonesPanel
          organizationId={activeOrganizationId}
          projectId={visibleProject.id}
          organizationRole={activeOrganization?.role ?? "AUDITOR"}
          tasks={visibleTasks}
        />
      )}

      {/* Project details */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900 xl:col-span-2">
          <h2 className="mb-5 text-lg font-semibold text-gray-900 dark:text-white">
            Project overview
          </h2>

          <p className="leading-7 text-gray-500">
            Manage tasks, track progress, collaborate with your team, and monitor
            milestones for {projectName}.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailItem
              icon={<CalendarDays size={18} />}
              label="Start date"
              value={
                visibleProject?.startDate
                    ? new Date(visibleProject.startDate).toLocaleDateString()
                  : "Not set"
              }
            />

            <DetailItem
              icon={<CalendarDays size={18} />}
              label="Due date"
              value={
                visibleProject?.dueDate
                    ? new Date(visibleProject.dueDate).toLocaleDateString()
                  : "Not set"
              }
            />
          </div>
        </div>

        {/* Task status */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-5 text-lg font-semibold text-gray-900 dark:text-white">
            Task status
          </h2>

          <div className="space-y-4">
            <TaskStatus
              label="Completed"
              value={taskMetricsUnavailable ? "—" : completedTasks}
            />
            <TaskStatus
              label="Remaining"
              value={
                taskMetricsUnavailable
                  ? "—"
                  : Math.max(totalTasks - completedTasks, 0)
              }
            />
          </div>

          <div className="mt-6 border-t border-gray-100 pt-5 dark:border-gray-800">
            <Link
              href="/dashboard"
              className="text-sm font-medium text-violet-600 hover:text-violet-700"
            >
              View dashboard →
            </Link>
          </div>
        </div>
      </div>

      {/* Edit modal */}
      {editOpen && visibleProject && canEditProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  Edit project
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Update your project details
                </p>
              </div>

              <button
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Project name
                </label>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Project name"
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Description
                </label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Describe your project..."
                  rows={3}
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
  <div>
    <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
      Start date
    </label>
    <input
      type="date"
      value={editStartDate}
      onChange={(e) => setEditStartDate(e.target.value)}
      className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
    />
  </div>

  <div>
    <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
      Due date
    </label>
    <input
      type="date"
      value={editDueDate}
      onChange={(e) => setEditDueDate(e.target.value)}
      className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
    />
  </div>
</div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setEditOpen(false)}
                className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                Cancel
              </button>

              <button
                onClick={handleSave}
                disabled={!editName.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-700 disabled:opacity-50"
              >
                <Save size={16} />
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  icon,
  title,
  value,
  description,
}: {
  icon: ReactNode;
  title: string;
  value: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div className="mb-4 text-violet-500">{icon}</div>
      <p className="text-sm text-gray-500">{title}</p>
      <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
        {value}
      </p>
      <p className="mt-1 text-xs text-gray-400">{description}</p>
    </div>
  );
}

function DetailItem({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-gray-50 p-4 dark:bg-gray-800/50">
      <div className="mt-0.5 text-violet-500">{icon}</div>
      <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="mt-1 font-medium text-gray-900 dark:text-white">{value}</p>
      </div>
    </div>
  );
}

function TaskStatus({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-gray-600 dark:text-gray-400">{label}</span>
      <span className="font-semibold text-gray-900 dark:text-white">{value}</span>
    </div>
  );
}
