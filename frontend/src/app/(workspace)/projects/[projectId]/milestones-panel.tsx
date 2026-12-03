"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  milestoneService,
  type Milestone,
  type MilestoneStatus,
} from "@/features/projects/milestone.service";
import type { Task } from "@/features/tasks/task.service";

type Props = {
  organizationId: string;
  projectId: string;
  organizationRole: string;
  tasks: Task[];
};

const statuses: MilestoneStatus[] = ["PENDING", "IN_PROGRESS", "COMPLETED"];

export default function MilestonesPanel({
  organizationId,
  projectId,
  organizationRole,
  tasks,
}: Props) {
  const canEdit = ["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(organizationRole);
  const canDelete = organizationRole === "OWNER";
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedScope, setLoadedScope] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Milestone | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<MilestoneStatus>("PENDING");
  const isMilestonesLoading =
    loading || loadedScope !== `${organizationId}:${projectId}`;

  const loadMilestones = useCallback(async () => {
    setLoading(true);
    try {
      const result = await milestoneService.list(organizationId, projectId);
      setMilestones(result);
      setLoadedScope(`${organizationId}:${projectId}`);
      setError("");
    } catch (loadError) {
      setLoadedScope(`${organizationId}:${projectId}`);
      setError(loadError instanceof Error ? loadError.message : "Unable to load milestones.");
    } finally {
      setLoading(false);
    }
  }, [organizationId, projectId]);

  useEffect(() => {
    let cancelled = false;
    milestoneService
      .list(organizationId, projectId)
      .then((result) => {
        if (!cancelled) {
          setMilestones(result);
          setLoadedScope(`${organizationId}:${projectId}`);
          setError("");
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setLoadedScope(`${organizationId}:${projectId}`);
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load milestones.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [organizationId, projectId]);

  function openCreate() {
    setEditing(null);
    setTitle("");
    setDescription("");
    setDueDate("");
    setStatus("PENDING");
    setFormOpen(true);
    setError("");
  }

  function openEdit(milestone: Milestone) {
    setEditing(milestone);
    setTitle(milestone.title);
    setDescription(milestone.description ?? "");
    setDueDate(milestone.dueDate?.slice(0, 10) ?? "");
    setStatus(milestone.status);
    setFormOpen(true);
    setError("");
  }

  async function saveMilestone(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (title.trim().length < 2) {
      setError("Milestone name must contain at least 2 characters.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const input = {
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate || null,
      };
      if (editing) {
        await milestoneService.update(organizationId, projectId, editing.id, {
          ...input,
          status,
        });
      } else {
        await milestoneService.create(organizationId, projectId, input);
      }
      setFormOpen(false);
      await loadMilestones();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save milestone.");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(milestone: Milestone, nextStatus: MilestoneStatus) {
    setError("");
    try {
      const updated = await milestoneService.update(organizationId, projectId, milestone.id, {
        status: nextStatus,
      });
      setMilestones((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Unable to update milestone status.");
    }
  }

  async function deleteMilestone(milestone: Milestone) {
    if (!window.confirm(`Delete milestone "${milestone.title}"?`)) return;
    setError("");
    try {
      await milestoneService.remove(organizationId, projectId, milestone.id);
      setMilestones((current) => current.filter((item) => item.id !== milestone.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete milestone.");
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-gray-900 dark:text-white">Milestones</h2>
          <p className="mt-1 text-sm text-gray-500">Track project delivery targets and related tasks.</p>
        </div>
        {canEdit && (
          <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700">
            <Plus size={16} /> Add milestone
          </button>
        )}
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {isMilestonesLoading ? (
        <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-violet-600" /></div>
      ) : milestones.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-200 py-8 text-center text-sm text-gray-500">
          No milestones have been created for this project.
        </p>
      ) : (
        <div className="space-y-3">
          {milestones.map((milestone) => {
            const linkedTasks = tasks.filter((task) => task.milestoneId === milestone.id);
            const complete = linkedTasks.filter((task) => task.status === "COMPLETED").length;
            const progress = linkedTasks.length ? Math.round((complete / linkedTasks.length) * 100) : 0;
            return (
              <article key={milestone.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-gray-900 dark:text-white">{milestone.title}</h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-gray-500">{milestone.description || "No description provided."}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {canEdit ? (
                      <select
                        aria-label={`Status for ${milestone.title}`}
                        value={milestone.status}
                        onChange={(event) => void updateStatus(milestone, event.target.value as MilestoneStatus)}
                        className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-700"
                      >
                        {statuses.map((item) => <option key={item} value={item}>{item.replace(/_/g, " ")}</option>)}
                      </select>
                    ) : (
                      <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">{milestone.status.replace(/_/g, " ")}</span>
                    )}
                    {canEdit && (
                      <button type="button" onClick={() => openEdit(milestone)} aria-label={`Edit ${milestone.title}`} className="rounded-lg p-2 text-gray-400 hover:bg-violet-50 hover:text-violet-600">
                        <Pencil size={15} />
                      </button>
                    )}
                    {canDelete && (
                      <button type="button" onClick={() => void deleteMilestone(milestone)} aria-label={`Delete ${milestone.title}`} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1"><CalendarDays size={14} /> Due {milestone.dueDate ? new Date(milestone.dueDate).toLocaleDateString() : "date not set"}</span>
                  <span>{linkedTasks.length} linked task{linkedTasks.length === 1 ? "" : "s"}</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                  <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1 text-right text-xs text-gray-400">{progress}% complete</p>
                {linkedTasks.length > 0 ? (
                  <ul className="mt-3 divide-y divide-gray-100 dark:divide-gray-800">
                    {linkedTasks.map((task) => (
                      <li key={task.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="truncate text-gray-700 dark:text-gray-300">{task.title}</span>
                        <span className="shrink-0 text-xs text-gray-400">{task.status.replace(/_/g, " ")}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-gray-400">No tasks are linked to this milestone yet.</p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setFormOpen(false); }}>
          <form onSubmit={saveMilestone} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">{editing ? "Edit milestone" : "Create milestone"}</h3>
              <button type="button" aria-label="Close milestone form" onClick={() => setFormOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={17} /></button>
            </div>
            <label className="block text-sm font-medium text-slate-700">Name
              <input required minLength={2} maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2" />
            </label>
            <label className="block text-sm font-medium text-slate-700">Description
              <textarea maxLength={2000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2" />
            </label>
            <label className="block text-sm font-medium text-slate-700">Due date
              <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2" />
            </label>
            {editing && (
              <label className="block text-sm font-medium text-slate-700">Status
                <select value={status} onChange={(event) => setStatus(event.target.value as MilestoneStatus)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2">
                  {statuses.map((item) => <option key={item} value={item}>{item.replace(/_/g, " ")}</option>)}
                </select>
              </label>
            )}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {saving && <Loader2 size={15} className="animate-spin" />} Save
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
