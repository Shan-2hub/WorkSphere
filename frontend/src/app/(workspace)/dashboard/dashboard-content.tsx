
"use client";
import { useEffect, useMemo, useState } from "react";
import {
  FolderKanban,
  CheckSquare,
  Users,
  Clock,
  CalendarDays,
  X,
  ChevronDown,
} from "lucide-react";
import ActivityFeed from "@/components/activity/activity-feed";
import { apiClient } from "@/lib/api/client";
import { taskService, type Task as ApiTask } from "@/features/tasks/task.service";
import { useWorkspace } from "@/features/workspace/workspace-context";
import { projectService, type Project } from "@/features/projects/project.service";
import { useRouter } from "next/navigation";
import { WORKSPACE_PROJECTS_CHANGED } from "@/lib/events/workspace-events";

type Task = ApiTask & {
  project: string;
  assignee: string;
  date: string;
  displayStatus: string;
  displayPriority: string;
};

function extractTeamRecords(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;

  if (!value || typeof value !== "object") return [];

  const record = value as Record<string, unknown>;

  if (Array.isArray(record.data)) return record.data;
  if (Array.isArray(record.teams)) return record.teams;
  if (Array.isArray(record.results)) return record.results;

  if (record.data && typeof record.data === "object") {
    return extractTeamRecords(record.data);
  }

  return [];
}

export default function Dashboard() {
  const {
    activeNav,
    search,
    activeOrganization,
    activeOrganizationId,
    currentUser,
    organizationsLoading,
  } = useWorkspace();
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
const [projectsLoading, setProjectsLoading] = useState(true);
const [projectsError, setProjectsError] = useState<string | null>(null);
const [tasks, setTasks] = useState<Task[]>([]);
const [tasksLoading, setTasksLoading] = useState(true);
const [tasksError, setTasksError] = useState<string | null>(null);
const [teamCount, setTeamCount] = useState<number | null>(null);
const [teamCountOrganizationId, setTeamCountOrganizationId] = useState<string | null>(null);
useEffect(() => {
  if (organizationsLoading) return;
  if (!activeOrganizationId) return;

  let cancelled = false;
  const organizationId = activeOrganizationId;

  async function loadTeams() {
    try {
      const response = await apiClient.get<unknown>(
        `/organizations/${encodeURIComponent(organizationId)}/teams`,
      );

      const teams = extractTeamRecords(response);

      if (!cancelled) {
        setTeamCount(teams.length);
        setTeamCountOrganizationId(organizationId);
      }
    } catch {
      if (!cancelled) {
        setTeamCount(null);
        setTeamCountOrganizationId(organizationId);
      }
    }
  }

  void loadTeams();

  return () => {
    cancelled = true;
  };
}, [activeOrganizationId, organizationsLoading]);
useEffect(() => {
  if (organizationsLoading || projectsLoading) return;

  let cancelled = false;

  async function loadTasks() {
    if (!activeOrganizationId) {
      setTasks([]);
      setTasksLoading(false);
      setTasksError(null);
      return;
    }

    setTasksLoading(true);
    setTasksError(null);

    try {
      const taskGroups = await Promise.all(
        projects.map((project) =>
          taskService.getAllTasks(activeOrganizationId, project.id),
        ),
      );

      const projectTasks: Task[] = taskGroups.flatMap((group) =>
        group.map((task) => {
          const project = projects.find(
            (item) => item.id === task.projectId,
          );

          return {
            ...task,
            project: project?.name ?? "Unknown project",
            assignee: task.assigneeId ? "Assigned" : "Unassigned",
            date: task.dueDate
              ? new Date(task.dueDate).toLocaleDateString()
              : "No due date",
            displayStatus: {
              TODO: "To Do",
              IN_PROGRESS: "In Progress",
              IN_REVIEW: "Review",
              COMPLETED: "Completed",
            }[task.status],
            displayPriority:
              task.priority.charAt(0) +
              task.priority.slice(1).toLowerCase(),
          };
        }),
      );

      if (!cancelled) setTasks(projectTasks);
    } catch (error) {
      if (!cancelled) {
        setTasksError(
          error instanceof Error ? error.message : "Failed to load tasks",
        );
      }
    } finally {
      if (!cancelled) setTasksLoading(false);
    }
  }

  void loadTasks();

  return () => {
    cancelled = true;
  };
}, [activeOrganizationId, organizationsLoading, projects, projectsLoading]);
useEffect(() => {
  if (organizationsLoading) return;

  let cancelled = false;

  async function loadProjects() {
    if (!activeOrganizationId) {
      setProjects([]);
      setProjectsLoading(false);
      setProjectsError(null);
      return;
    }

    setProjectsLoading(true);
    setProjectsError(null);

    try {
      const fetchedProjects =
        await projectService.getAllProjects(activeOrganizationId);

      if (!cancelled) {
        setProjects(fetchedProjects);
      }
    } catch (error) {
      if (!cancelled) {
        setProjectsError(
          error instanceof Error ? error.message : "Failed to load projects",
        );
      }
    } finally {
      if (!cancelled) {
        setProjectsLoading(false);
      }
    }
  }

  void loadProjects();
  window.addEventListener(WORKSPACE_PROJECTS_CHANGED, loadProjects);

  return () => {
    cancelled = true;
    window.removeEventListener(WORKSPACE_PROJECTS_CHANGED, loadProjects);
  };
}, [activeOrganizationId, organizationsLoading]);
  const [dateFilter, setDateFilter] = useState("All tasks");
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const searchQuery = search.trim().toLowerCase();

  const filteredTasks = useMemo(() => {
  return tasks.filter((task) => {
    const text = [
      task.title,
      task.description,
      task.project,
      task.displayStatus,
      task.displayPriority,
      task.assignee,
      task.date,
    ]
      .join(" ")
      .toLowerCase();

    if (searchQuery && !text.includes(searchQuery)) return false;

    if (dateFilter === "All tasks") return true;

    if (!task.dueDate) return false;

    const taskDate = new Date(`${task.dueDate.slice(0, 10)}T00:00:00`);
    const now = new Date();

    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(now.getDate() - now.getDay());

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 7);

    if (dateFilter === "This week") {
      return taskDate >= startOfWeek && taskDate < endOfWeek;
    }

    if (dateFilter === "Last week") {
      const lastWeekStart = new Date(startOfWeek);
      lastWeekStart.setDate(startOfWeek.getDate() - 7);

      return taskDate >= lastWeekStart && taskDate < startOfWeek;
    }

    return true;
  });
}, [tasks, searchQuery, dateFilter]);

  const completedCount = tasks.filter(
  (task) => task.status === "COMPLETED",
).length;
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const overdueCount = tasks.filter((task) => {
    if (!task.dueDate || task.status === "COMPLETED") return false;
    const dueDateKey = task.dueDate.slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(dueDateKey) && dueDateKey < todayKey;
  }).length;

  const stats = [
    {
      label: "Total Projects",
      value: projectsLoading || projectsError ? "—" : projects.length,
      note: "Projects in workspace",
      icon: FolderKanban,
    },
    {
      label: "Tasks Completed",
      value: tasksLoading || tasksError ? "—" : completedCount,
      note: "Completed workspace tasks",
      icon: CheckSquare,
    },
    {
  label: "Teams",
  value: organizationsLoading
    ? "—"
    : !activeOrganizationId
      ? 0
      : teamCountOrganizationId === activeOrganizationId
        ? teamCount ?? "—"
        : "—",
  note: organizationsLoading
    ? "Loading workspace"
    : !activeOrganizationId
    ? "No active workspace"
    : teamCountOrganizationId !== activeOrganizationId
      ? "Loading teams"
      : teamCount === null
      ? "Unable to load teams"
      : "Teams in workspace",
  icon: Users,
},
    {
      label: "Overdue Tasks",
      value: tasksLoading || tasksError ? "—" : overdueCount,
      note: "Open tasks past their due date",
      icon: Clock,
    },
  ];

  return (
    <div className="mx-auto max-w-[1440px] p-5 md:p-8">
      {/* Overview Welcome */}
      {activeNav === "Overview" && (
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">
              {activeOrganization
                ? `${activeOrganization.role.replace(/_/g, " ")} dashboard`
                : "Personal workspace"}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight md:text-[28px]">
              Welcome, {currentUser.name}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {activeOrganization?.role === "AUDITOR"
                ? "Review workspace activity and delivery metrics in read-only mode."
                : activeOrganization?.role === "MEMBER"
                  ? "Track your work and the projects you contribute to."
                  : activeOrganization?.role === "PROJECT_MANAGER"
                    ? "Monitor project delivery and keep team work moving."
                    : "Manage your workspace projects, teams, and activity."}
            </p>
          </div>

          <div className="relative">
            <button
              onClick={() => setShowDateFilter((prev) => !prev)}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 shadow-sm hover:bg-slate-50"
            >
              <CalendarDays size={16} />
              {dateFilter}
              <ChevronDown size={14} />
            </button>

            {showDateFilter && (
              <div className="absolute right-0 top-11 z-20 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                {["All tasks", "This week", "Last week"].map((option) => (
                  <button
                    key={option}
                    onClick={() => {
                      setDateFilter(option);
                      setShowDateFilter(false);
                    }}
                    className={`block w-full px-4 py-2.5 text-left text-sm hover:bg-slate-50 ${
                      dateFilter === option
                        ? "font-medium text-indigo-600"
                        : "text-slate-600"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* KPI Cards */}
      {activeNav === "Overview" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">{stat.label}</p>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
                    <Icon size={17} />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold tracking-tight">
                  {stat.value}
                </p>
                <p className="mt-2 text-xs text-slate-400">{stat.note}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Projects + Activity */}
      {activeNav === "Overview" && (
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1.5fr_1fr]">
          {/* Projects Overview */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Projects Overview</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Track progress across active projects
                </p>
              </div>
              <button
                onClick={() => router.push("/projects")}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                View all →
              </button>
            </div>

            {projectsLoading ? (
  <div className="py-8 text-center text-sm text-slate-400">
    Loading projects...
  </div>
) : projectsError ? (
  <div className="py-8 text-center text-sm text-red-500">
    {projectsError}
  </div>
) : projects.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">
                No projects yet. Create your first project to get started.
              </div>
            ) : (
              <div className="space-y-5">
                {projects.map((project) => (
                  <div
                    key={project.id}
                    onClick={() => router.push(`/projects/${project.id}`)}
                    className="cursor-pointer rounded-xl transition hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
  className="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold text-white"
  style={{ backgroundColor: project.color || "#6366f1" }}
>
  {project.name.charAt(0).toUpperCase()}
</span>
                        <div>
                          <p className="text-sm font-semibold">{project.name}</p>
                          <p className="text-xs text-slate-400">
  {project.status.replace("_", " ")}
</p>
                        </div>
                      </div>
                    </div>

                    <p className="mt-2 text-right text-xs text-slate-400">
  Due{" "}
  {project.dueDate
    ? new Date(project.dueDate).toLocaleDateString()
    : "No due date"}
</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Activity */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Recent Activity</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Latest workspace updates
                </p>
              </div>
              <button
                onClick={() => router.push("/activity")}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                View all →
              </button>
            </div>

            <ActivityFeed limit={5} compact />
          </section>
        </div>
      )}

      {/* Projects Page */}
      {activeNav === "Projects" && (
        <section>
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
            <p className="mt-1 text-sm text-slate-500">
              Track and manage all your workspace projects.
            </p>
          </div>

          {projectsLoading ? (
  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
    Loading projects...
  </div>
) : projectsError ? (
  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-red-500">
    {projectsError}
  </div>
) : projects.length === 0 ? (
  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
    No projects yet.
  </div>
) : (
  <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
    {projects.map((project) => (
      <button
        key={project.id}
        onClick={() => router.push(`/projects/${project.id}`)}
        className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
      >
        <div className="flex items-start justify-between">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-xl text-sm font-bold text-white"
            style={{ backgroundColor: project.color || "#6366f1" }}
          >
            {project.name.substring(0, 1)}
          </div>

          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {project.status.replace("_", " ")}
          </span>
        </div>

        <h3 className="mt-4 font-semibold">{project.name}</h3>

        <p className="mt-1 text-sm text-slate-500">
          {project.description || "No description"}
        </p>

        <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
          <span>{project.status.replace("_", " ")}</span>
          <span>
            Due{" "}
            {project.dueDate
              ? new Date(project.dueDate).toLocaleDateString()
              : "No due date"}
          </span>
        </div>
      </button>
    ))}
  </div>
)}
        </section>
      )}

      {/* Activity Page */}
      {activeNav === "Activity" && (
  <section>
    <div className="mb-6">
      <h1 className="text-2xl font-bold tracking-tight">Activity</h1>
      <p className="mt-1 text-sm text-slate-500">
        Recent actions recorded across your workspace.
      </p>
    </div>

    <div className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
      <ActivityFeed limit={50} />
    </div>
  </section>
)}

      {/* My Tasks */}
      {activeNav === "My Tasks" && (
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">My Tasks</h1>
          <p className="mt-1 text-sm text-slate-500">
            View, track, and manage your assigned tasks.
          </p>
        </div>
      )}

      {(activeNav === "Overview" || activeNav === "My Tasks") && (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 md:p-6">
            <div>
              <h2 className="font-semibold">My Tasks</h2>
              <p className="mt-1 text-xs text-slate-400">
                Current task dataset · Showing {filteredTasks.length} tasks
              </p>
            </div>
            <button
              onClick={() => router.push("/tasks")}
              className="text-xs font-semibold text-indigo-600"
            >
              View all tasks →
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-400">
                <tr>
                  <th className="px-6 py-3 font-medium">Task</th>
                  <th className="px-6 py-3 font-medium">Project</th>
                  <th className="px-6 py-3 font-medium">Assignee</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Priority</th>
                  <th className="px-6 py-3 font-medium">Due date</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
  {tasksLoading ? (
    <tr>
      <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
        Loading tasks...
      </td>
    </tr>
  ) : tasksError ? (
    <tr>
      <td colSpan={6} className="px-6 py-8 text-center text-red-500">
        {tasksError}
      </td>
    </tr>
  ) : (
    <>
      {filteredTasks.map((task) => (
        <tr
          key={task.id}
          onClick={() => setSelectedTask(task)}
          className="cursor-pointer hover:bg-slate-50/70"
        >
          <td className="px-6 py-4 font-medium">{task.title}</td>
          <td className="px-6 py-4 text-slate-500">{task.project}</td>
          <td className="px-6 py-4">
            {task.assignee}
          </td>
          <td className="px-6 py-4">{task.displayStatus}</td>
          <td className="px-6 py-4">{task.displayPriority}</td>
          <td className="px-6 py-4 text-slate-500">{task.date}</td>
        </tr>
      ))}

      {filteredTasks.length === 0 && (
        <tr>
          <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
            No tasks match your search or date filter.
          </td>
        </tr>
      )}
    </>
  )}
</tbody>
            </table>
          </div>
        </section>
      )}

      {/* Task Details Modal */}
      {selectedTask && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm"
          onClick={() => setSelectedTask(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-indigo-600">Task details</p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">
                  {selectedTask.title}
                </h2>
              </div>
              <button
                onClick={() => setSelectedTask(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs text-slate-400">Project</p>
                <p className="mt-1 text-sm font-medium">{selectedTask.project}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-400">Status</p>
                  <p className="mt-1 text-sm font-medium">{selectedTask.status}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Priority</p>
                  <p className="mt-1 text-sm font-medium">{selectedTask.priority}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Assignee</p>
                  <p className="mt-1 text-sm font-medium">{selectedTask.assignee}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Due date</p>
                  <p className="mt-1 text-sm font-medium">{selectedTask.date}</p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setSelectedTask(null)}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="py-7 text-center text-xs text-slate-400">
        © 2026 WorkSphere · Built for teams that do great work.
      </footer>
    </div>
  );
}
