"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FolderKanban,
  Search,
  Plus,
  CalendarDays,
  ArrowUpRight,
  RefreshCw,
} from "lucide-react";
import { useWorkspace } from "@/features/workspace/workspace-context";
import { projectService, type Project } from "@/features/projects/project.service";

const statusStyles: Record<Project["status"], string> = {
  PLANNING: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  ACTIVE: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  ON_HOLD: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  COMPLETED: "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
  ARCHIVED: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

function formatStatus(status: Project["status"]) {
  return status.replace(/_/g, " ");
}

function formatDate(date: string | null) {
  if (!date) return "No deadline";

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "No deadline";

  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function ProjectsPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    activeOrganization,
    activeOrganizationId,
    organizationsLoading,
    search,
    setSearch,
  } = useWorkspace();
  const canManageProjects =
    activeOrganization !== null &&
    ["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(activeOrganization.role);

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [createModalState, setCreateModalState] = useState(false);
  const createRequested = searchParams.get("create") === "1";
  const createModalOpen = createModalState || createRequested;
  const setCreateModalOpen = (open: boolean) => {
    setCreateModalState(open);
    if (!open && createRequested) router.replace("/projects");
  };
  const [creatingProject, setCreatingProject] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDescription, setNewProjectDescription] = useState("");
  const [newProjectColor, setNewProjectColor] = useState("#6366f1");
  const [newProjectStartDate, setNewProjectStartDate] = useState("");
  const [newProjectDueDate, setNewProjectDueDate] = useState("");

  async function loadProjects() {
    if (!activeOrganizationId) {
      setProjects([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await projectService.getAllProjects(activeOrganizationId);
      setProjects(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load projects");
    } finally {
      setLoading(false);
    }
  }

    async function handleCreateProject(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!activeOrganizationId) {
      setCreateError("Please select an organization first.");
      return;
    }

    const trimmedName = newProjectName.trim();

    if (trimmedName.length < 2) {
      setCreateError("Project name must be at least 2 characters.");
      return;
    }

    setCreatingProject(true);
    setCreateError(null);

    try {
      await projectService.createProject(activeOrganizationId, {
        name: trimmedName,
        description: newProjectDescription.trim() || undefined,
        color: newProjectColor,
        startDate: newProjectStartDate || undefined,
        dueDate: newProjectDueDate || undefined,
      });

      setCreateModalOpen(false);
      setNewProjectName("");
      setNewProjectDescription("");
      setNewProjectColor("#6366f1");
      setNewProjectStartDate("");
      setNewProjectDueDate("");

      await loadProjects();
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Failed to create project."
      );
    } finally {
      setCreatingProject(false);
    }
  }

  useEffect(() => {
  if (organizationsLoading) return;

  let cancelled = false;

  async function fetchProjects() {
    if (!activeOrganizationId) {
      setProjects([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await projectService.getAllProjects(activeOrganizationId);

      if (!cancelled) {
        setProjects(data);
      }
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error ? err.message : "Failed to load projects",
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void fetchProjects();

  return () => {
    cancelled = true;
  };
}, [activeOrganizationId, organizationsLoading]);

  const filteredProjects = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return projects.filter((project: Project) => {
      const matchesSearch =
        project.name.toLowerCase().includes(normalizedSearch) ||
        (project.description ?? "").toLowerCase().includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "ALL" || project.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [projects, search, statusFilter]);
  const activeCount = projects.filter((p) => p.status === "ACTIVE").length;
  const completedCount = projects.filter((p) => p.status === "COMPLETED").length;

  return (
    <div className="min-h-full space-y-6 p-6 md:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Projects
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage and track your organization&apos;s projects.
          </p>
        </div>

        {canManageProjects && (
          <button
            onClick={() => {
  setCreateError(null);
  setCreateModalOpen(true);
}}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
          >
            <Plus size={16} />
            Create project
          </button>
        )}
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500 dark:text-gray-400">Total Projects</p>
          <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
            {loading ? "—" : projects.length}
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500 dark:text-gray-400">Active Projects</p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {loading ? "—" : activeCount}
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500 dark:text-gray-400">Completed</p>
          <p className="mt-2 text-2xl font-bold text-purple-600">
            {loading ? "—" : completedCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="w-full rounded-xl border border-gray-200 bg-white py-3 pl-10 pr-4 text-sm outline-none transition focus:border-gray-400 dark:border-gray-800 dark:bg-gray-900 dark:text-white"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none dark:border-gray-800 dark:bg-gray-900 dark:text-white"
        >
          <option value="ALL">All statuses</option>
          <option value="PLANNING">Planning</option>
          <option value="ACTIVE">Active</option>
          <option value="ON_HOLD">On Hold</option>
          <option value="COMPLETED">Completed</option>
          <option value="ARCHIVED">Archived</option>
        </select>

        <button
          onClick={loadProjects}
          disabled={loading}
          title="Refresh projects"
          className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-3 text-gray-600 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {/* Project list */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-48 animate-pulse rounded-2xl border border-gray-200 bg-gray-100 dark:border-gray-800 dark:bg-gray-900"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 dark:border-red-900 dark:bg-red-950/30">
          <p className="font-medium text-red-700 dark:text-red-400">
            Could not load projects
          </p>
          <p className="mt-1 text-sm text-red-600 dark:text-red-300">{error}</p>
          <button
            onClick={loadProjects}
            className="mt-4 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 dark:border-red-900 dark:text-red-300"
          >
            Try again
          </button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 px-6 py-16 text-center dark:border-gray-700">
          <FolderKanban size={36} className="mx-auto text-gray-400" />
          <h3 className="mt-4 font-semibold text-gray-900 dark:text-white">
            {projects.length === 0 ? "No projects yet" : "No matching projects"}
          </h3>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            {projects.length === 0
              ? "Projects created in your organization will appear here."
              : "Try changing your search or status filter."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((project) => (
            <div
              key={project.id}
              onClick={() => router.push(`/projects/${project.id}`)}
              className="group cursor-pointer rounded-2xl border border-gray-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-md dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-xl"
                  style={{ backgroundColor: project.color || "#6366f1" }}
                >
                  <FolderKanban size={20} className="text-white" />
                </div>

                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[project.status]}`}
                >
                  {formatStatus(project.status)}
                </span>
              </div>

              <div className="mt-4">
                <h3 className="font-semibold text-gray-900 transition group-hover:text-indigo-600 dark:text-white">
                  {project.name}
                  <ArrowUpRight
                    size={14}
                    className="ml-1 inline opacity-0 transition group-hover:opacity-100"
                  />
                </h3>

                <p className="mt-2 line-clamp-2 min-h-10 text-sm text-gray-500 dark:text-gray-400">
                  {project.description || "No description provided."}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-gray-100 pt-4 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <CalendarDays size={14} />
                <span>Due {formatDate(project.dueDate)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

            {/* Create Project Modal */}
      {createModalOpen && canManageProjects && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  Create New Project
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Set up a new project for your organization.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!creatingProject) {
                    setCreateModalOpen(false);
                    setCreateError(null);
                  }
                }}
                disabled={creatingProject}
                className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4">
              {/* Project Name */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Project Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={200}
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="e.g. Website Redesign"
                  className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </div>

              {/* Description */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={5000}
                  value={newProjectDescription}
                  onChange={(e) => setNewProjectDescription(e.target.value)}
                  placeholder="What is this project about?"
                  className="w-full resize-none rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </div>

              {/* Project Color */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Project Color
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={newProjectColor}
                    onChange={(e) => setNewProjectColor(e.target.value)}
                    className="h-10 w-14 cursor-pointer rounded-lg border border-gray-300 bg-transparent p-1 dark:border-gray-700"
                  />
                  <span className="text-sm text-gray-500 dark:text-gray-400">
                    {newProjectColor}
                  </span>
                </div>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={newProjectStartDate}
                    onChange={(e) => setNewProjectStartDate(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={newProjectDueDate}
                    onChange={(e) => setNewProjectDueDate(e.target.value)}
                    min={newProjectStartDate || undefined}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Error */}
              {createError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400">
                  {createError}
                </div>
              )}

              {/* Actions */}
              <div className="flex justify-end gap-3 border-t border-gray-200 pt-4 dark:border-gray-800">
                <button
                  type="button"
                  disabled={creatingProject}
                  onClick={() => {
                    setCreateModalOpen(false);
                    setCreateError(null);
                  }}
                  className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={creatingProject || !newProjectName.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creatingProject ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus size={16} />
                      Create Project
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
