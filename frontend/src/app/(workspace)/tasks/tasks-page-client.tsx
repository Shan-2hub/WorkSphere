
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useWorkspace } from "@/features/workspace/workspace-context";
import { projectService, type Project } from "@/features/projects/project.service";
import {
  taskService,
  type Task as ApiTask,
  type TaskPriority,
} from "@/features/tasks/task.service";
import { WORKSPACE_TASKS_CHANGED } from "@/lib/events/workspace-events";
import { organizationMemberService, type OrganizationMember } from "@/features/organizations/member.service";
import TaskDetailsPanel from "./task-details-panel";
import { milestoneService, type Milestone } from "@/features/projects/milestone.service";

type WorkspaceTask = ApiTask & {
  projectName: string;
};

export default function TasksPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    activeOrganization,
    activeOrganizationId,
    organizationsLoading,
    search,
  } = useWorkspace();
  const canCreateTasks =
    activeOrganization !== null && activeOrganization.role !== "AUDITOR";

  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [membersOrganizationId, setMembersOrganizationId] = useState<string | null>(null);
  const [milestonesForCreate, setMilestonesForCreate] = useState<Milestone[]>([]);
  const [milestonesError, setMilestonesError] = useState<string | null>(null);
  const [milestonesProjectId, setMilestonesProjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [createModalState, setCreateModalState] = useState(false);
  const createRequested = searchParams.get("create") === "1";
  const showCreateModal = createModalState || createRequested;
  const setShowCreateModal = (open: boolean) => {
    setCreateModalState(open);
    if (!open && createRequested) router.replace("/tasks");
  };
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedTask, setSelectedTask] = useState<WorkspaceTask | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [dueDate, setDueDate] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [milestoneId, setMilestoneId] = useState("");

  useEffect(() => {
    const reloadTasks = () => setReloadKey((value) => value + 1);
    window.addEventListener(WORKSPACE_TASKS_CHANGED, reloadTasks);

    return () => {
      window.removeEventListener(WORKSPACE_TASKS_CHANGED, reloadTasks);
    };
  }, []);

  const availableProjects = projects.filter(
    (project) => project.status !== "ARCHIVED",
  );
  const projectIdForCreate = availableProjects.some(
    (project) => project.id === selectedProjectId,
  )
    ? selectedProjectId
    : availableProjects[0]?.id || "";
  const activeMembers = useMemo(
    () => (membersOrganizationId === activeOrganizationId ? members : []),
    [activeOrganizationId, members, membersOrganizationId],
  );
  const activeMembersError =
    membersOrganizationId === activeOrganizationId ? membersError : null;
  const availableMilestones =
    milestonesProjectId === projectIdForCreate ? milestonesForCreate : [];
  const availableMilestonesError =
    milestonesProjectId === projectIdForCreate ? milestonesError : null;
  const selectedAssigneeId = activeMembers.some(
    (member) => member.id === assigneeId,
  )
    ? assigneeId
    : "";
  const selectedMilestoneId = availableMilestones.some(
    (milestone) => milestone.id === milestoneId,
  )
    ? milestoneId
    : "";
  const selectedTaskForOrganization =
    selectedTask?.organizationId === activeOrganizationId ? selectedTask : null;

  useEffect(() => {
    if (organizationsLoading) return;

    let cancelled = false;
    const organizationId = activeOrganizationId;

    async function fetchTasks() {
      await Promise.resolve();
      if (cancelled) return;

      if (!organizationId) {
        setProjects([]);
        setTasks([]);
        setError(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const organizationProjects =
          await projectService.getAllProjects(organizationId);

        const taskGroups = await Promise.all(
          organizationProjects.map((project) =>
            taskService.getAllTasks(organizationId, project.id)
          )
        );

        const projectTasks: WorkspaceTask[] = taskGroups.flatMap(
          (group, index) =>
            group.map((task) => ({
              ...task,
              projectName: organizationProjects[index].name,
            }))
        );

        if (!cancelled) {
          setProjects(organizationProjects);
          setTasks(projectTasks);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load tasks"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchTasks();
    return () => {
      cancelled = true;
    };
  }, [activeOrganizationId, organizationsLoading, reloadKey]);

  useEffect(() => {
    if (organizationsLoading) return;
    if (!activeOrganizationId) {
      return;
    }

    let cancelled = false;
    void organizationMemberService
      .list(activeOrganizationId)
      .then((organizationMembers) => {
        if (!cancelled) {
          setMembers(organizationMembers);
          setMembersOrganizationId(activeOrganizationId);
          setMembersError(null);
        }
      })
      .catch((memberError: unknown) => {
        if (!cancelled) {
          setMembers([]);
          setMembersOrganizationId(activeOrganizationId);
          setMembersError(
            memberError instanceof Error
              ? memberError.message
              : "Unable to load organization members.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeOrganizationId, organizationsLoading]);

  useEffect(() => {
    if (!activeOrganizationId || !projectIdForCreate) {
      return;
    }

    let cancelled = false;
    void milestoneService
      .list(activeOrganizationId, projectIdForCreate)
      .then((items) => {
        if (!cancelled) {
          setMilestonesForCreate(items);
          setMilestonesProjectId(projectIdForCreate);
          setMilestonesError(null);
        }
      })
      .catch((milestoneError: unknown) => {
        if (!cancelled) {
          setMilestonesForCreate([]);
          setMilestonesProjectId(projectIdForCreate);
          setMilestonesError(
            milestoneError instanceof Error
              ? milestoneError.message
              : "Unable to load project milestones.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeOrganizationId, projectIdForCreate]);

  const counts = useMemo(
    () => ({
      total: tasks.length,
      todo: tasks.filter((task) => task.status === "TODO").length,
      inProgress: tasks.filter(
        (task) => task.status === "IN_PROGRESS"
      ).length,
      completed: tasks.filter(
        (task) => task.status === "COMPLETED"
      ).length,
    }),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();

    return tasks.filter((task) => {
      const matchesStatus =
        statusFilter === "ALL" || task.status === statusFilter;

      const matchesSearch =
        !query ||
        `${task.title} ${task.description ?? ""} ${task.projectName} ${task.status} ${task.priority} ${activeMembers.find((member) => member.id === task.assigneeId)?.name ?? ""} ${activeMembers.find((member) => member.id === task.assigneeId)?.email ?? ""} ${task.dueDate ?? ""}`
          .toLowerCase()
          .includes(query);

      return matchesStatus && matchesSearch;
    });
  }, [tasks, search, statusFilter, activeMembers]);

  async function handleCreateTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!activeOrganizationId || !projectIdForCreate) {
      setCreateError("Please select a project.");
      return;
    }

    if (title.trim().length < 2) {
      setCreateError("Task title must contain at least 2 characters.");
      return;
    }

    setCreating(true);
    setCreateError(null);

    try {
      await taskService.createTask(
        activeOrganizationId,
        projectIdForCreate,
        {
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          dueDate: dueDate || undefined,
          assigneeId: selectedAssigneeId || undefined,
          milestoneId: selectedMilestoneId || undefined,
        }
      );

      setTitle("");
      setDescription("");
      setPriority("MEDIUM");
      setDueDate("");
      setAssigneeId("");
      setMilestoneId("");
      setShowCreateModal(false);
      setReloadKey((value) => value + 1);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Failed to create task"
      );
    } finally {
      setCreating(false);
    }
  }

  const cards = [
    { label: "Total Tasks", value: counts.total },
    { label: "To Do", value: counts.todo },
    { label: "In Progress", value: counts.inProgress },
    { label: "Completed", value: counts.completed },
  ];

  const updateSelectedTask = useCallback((updatedTask: ApiTask) => {
    setTasks((current) =>
      current.map((task) =>
        task.id === updatedTask.id
          ? {
              ...updatedTask,
              projectName:
                current.find((item) => item.id === updatedTask.id)?.projectName ??
                "Unknown project",
            }
          : task,
      ),
    );
    setSelectedTask((current) =>
      current?.id === updatedTask.id
        ? {
            ...updatedTask,
            projectName: current.projectName,
          }
        : current,
    );
  }, []);

  return (
    <div className="mx-auto max-w-[1440px] p-5 md:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Tasks</h1>
          <p className="mt-1 text-sm text-slate-500">
            View and manage tasks across your workspace projects.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          {canCreateTasks && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setShowCreateModal(true);
              }}
              disabled={!activeOrganizationId}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={17} />
              Create Task
            </button>
          )}
        </div>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-sm text-slate-500">{card.label}</p>
            <p className="mt-3 text-3xl font-bold tracking-tight">
              {loading ? "—" : card.value}
            </p>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="font-semibold">All Tasks</h2>
            <p className="mt-1 text-xs text-slate-400">
              Showing {filteredTasks.length} tasks
            </p>
          </div>

          {activeMembersError && (
            <p role="alert" className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">
              Member names could not be loaded: {activeMembersError}
            </p>
          )}

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">All statuses</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="IN_REVIEW">In Review</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>

        {loading ? (
          <p className="p-10 text-center text-sm text-slate-400">
            Loading tasks...
          </p>
        ) : error ? (
          <p className="p-10 text-center text-sm text-red-500">{error}</p>
        ) : !activeOrganizationId ? (
          <p className="p-10 text-center text-sm text-slate-400">
            Select a workspace to view tasks.
          </p>
        ) : filteredTasks.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              {tasks.length === 0
                ? "No tasks in this workspace yet."
                : "No tasks found for this filter."}
            </p>
            {tasks.length === 0 && projects.length > 0 && (
              <p className="mt-2 text-sm text-slate-400">
                Create your first task to get started.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-400">
                <tr>
                  <th className="px-6 py-3 font-medium">Task</th>
                  <th className="px-6 py-3 font-medium">Project</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Priority</th>
                  <th className="px-6 py-3 font-medium">Assignee</th>
                  <th className="px-6 py-3 font-medium">Due date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTasks.map((task) => (
                  <tr
                    key={task.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`View details for ${task.title}`}
                    onClick={() => setSelectedTask(task)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedTask(task);
                      }
                    }}
                    className="cursor-pointer hover:bg-slate-50/70 focus:bg-slate-50 focus:outline-none"
                  >
                    <td className="px-6 py-4 font-medium">{task.title}</td>
                    <td className="px-6 py-4 text-slate-500">
                      {task.projectName}
                    </td>
                    <td className="px-6 py-4">
                      {task.status.replace(/_/g, " ")}
                    </td>
                    <td className="px-6 py-4">
                      {task.priority}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {activeMembers.find((member) => member.id === task.assigneeId)?.name ??
                        (task.assigneeId ? "Assigned member" : "Unassigned")}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {task.dueDate
                        ? new Date(task.dueDate).toLocaleDateString()
                        : "No due date"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      </section>

      {selectedTaskForOrganization && activeOrganizationId && activeOrganization && (
        <TaskDetailsPanel
          key={selectedTaskForOrganization.id}
          organizationId={activeOrganizationId}
          task={selectedTaskForOrganization}
          allTasks={tasks}
          projectName={selectedTaskForOrganization.projectName}
          members={activeMembers}
          organizationRole={activeOrganization.role}
          onClose={() => setSelectedTask(null)}
          onTaskUpdated={updateSelectedTask}
        />
      )}

      {showCreateModal && canCreateTasks && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !creating) {
              setShowCreateModal(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-task-title"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2
                  id="create-task-title"
                  className="text-lg font-semibold text-slate-900"
                >
                  Create a task
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Add a task to one of your workspace projects.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={creating}
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-4">
              <div>
                <label
                  htmlFor="task-project"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Project
                </label>
                <select
                  id="task-project"
                  required
                  value={projectIdForCreate}
                  onChange={(event) =>
                    {
                      setSelectedProjectId(event.target.value);
                      setMilestoneId("");
                    }
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-500"
                >
                  <option value="" disabled>
                    Select a project
                  </option>
                  {availableProjects
                    .map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                </select>
              </div>

              {availableProjects.length === 0 && (
                <p className="text-sm text-slate-500">
                  Create a project before adding tasks.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateModal(false);
                      router.push("/projects?create=1");
                    }}
                    className="font-semibold text-violet-600 hover:text-violet-700"
                  >
                    Create a project
                  </button>
                </p>
              )}

              <div>
                <label
                  htmlFor="task-title"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Task title
                </label>
                <input
                  id="task-title"
                  required
                  minLength={2}
                  maxLength={200}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Design the login page"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label htmlFor="task-assignee" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Assignee
                </label>
                <select
                  id="task-assignee"
                  value={selectedAssigneeId}
                  onChange={(event) => setAssigneeId(event.target.value)}
                  disabled={activeMembers.length === 0}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-500 disabled:bg-slate-50"
                >
                  <option value="">Unassigned</option>
                  {activeMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name} ({member.email})
                    </option>
                  ))}
                </select>
                {activeMembersError && <p className="mt-1 text-xs text-amber-700">{activeMembersError}</p>}
              </div>

                <div>
                  <label htmlFor="task-milestone" className="mb-1.5 block text-sm font-medium text-slate-700">
                    Milestone
                  </label>
                  <select
                    id="task-milestone"
                    value={selectedMilestoneId}
                    onChange={(event) => setMilestoneId(event.target.value)}
                    disabled={availableMilestones.length === 0}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-500 disabled:bg-slate-50"
                  >
                    <option value="">No milestone</option>
                    {availableMilestones.map((milestone) => (
                      <option key={milestone.id} value={milestone.id}>{milestone.title}</option>
                    ))}
                  </select>
                  {availableMilestonesError && <p className="mt-1 text-xs text-amber-700">{availableMilestonesError}</p>}
                </div>

              <div>
                <label
                  htmlFor="task-description"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="task-description"
                  rows={3}
                  maxLength={5000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Describe what needs to be done..."
                  className="w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="task-priority"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Priority
                  </label>
                  <select
                    id="task-priority"
                    value={priority}
                    onChange={(event) =>
                      setPriority(event.target.value as TaskPriority)
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-500"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="task-due-date"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Due date
                  </label>
                  <input
                    id="task-due-date"
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              {createError && (
                <p role="alert" className="text-sm text-red-600">
                  {createError}
                </p>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || availableProjects.length === 0}
                  className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
