"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  Loader2,
  Paperclip,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { ApiError } from "@/lib/api/types";
import {
  taskService,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "@/features/tasks/task.service";
import {
  taskInteractionsService,
  type TaskAttachment,
  type TaskComment,
} from "@/features/tasks/task-interactions.service";
import type { OrganizationMember } from "@/features/organizations/member.service";
import { milestoneService, type Milestone } from "@/features/projects/milestone.service";

type Props = {
  organizationId: string;
  task: Task;
  allTasks: Task[];
  projectName: string;
  members: OrganizationMember[];
  organizationRole: string;
  onClose: () => void;
  onTaskUpdated: (task: Task) => void;
};

const statuses: TaskStatus[] = ["TODO", "IN_PROGRESS", "IN_REVIEW", "COMPLETED"];
const priorities: TaskPriority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const maxAttachmentBytes = 10 * 1024 * 1024;

function errorText(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.status === 403) {
    return "Your role does not allow this action.";
  }
  return error instanceof Error ? error.message : fallback;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function TaskDetailsPanel({
  organizationId,
  task,
  allTasks,
  projectName,
  members,
  organizationRole,
  onClose,
  onTaskUpdated,
}: Props) {
  const canWrite = organizationRole !== "AUDITOR";
  const [currentTask, setCurrentTask] = useState(task);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [assigneeId, setAssigneeId] = useState(task.assigneeId ?? "");
  const [dueDate, setDueDate] = useState(task.dueDate?.slice(0, 10) ?? "");
  const [milestoneId, setMilestoneId] = useState(task.milestoneId ?? "");
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [milestoneError, setMilestoneError] = useState("");
  const [savingTask, setSavingTask] = useState(false);
  const [taskError, setTaskError] = useState("");

  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState("");
  const [commentText, setCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  const [subtasks, setSubtasks] = useState<Task[]>([]);
  const [subtasksLoading, setSubtasksLoading] = useState(true);
  const [subtasksError, setSubtasksError] = useState("");
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [creatingSubtask, setCreatingSubtask] = useState(false);

  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [attachmentsLoading, setAttachmentsLoading] = useState(true);
  const [attachmentsError, setAttachmentsError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const parentTask = useMemo(
    () => currentTask.parentTaskId
      ? allTasks.find((item) => item.id === currentTask.parentTaskId)
      : undefined,
    [allTasks, currentTask.parentTaskId],
  );
  const parentTaskLabel = parentTask?.title ?? currentTask.parentTaskId;
  const assignee = members.find((member) => member.id === currentTask.assigneeId);

  useEffect(() => {
    let cancelled = false;

    void milestoneService.list(organizationId, task.projectId)
      .then((items) => { if (!cancelled) setMilestones(items); })
      .catch((error: unknown) => { if (!cancelled) setMilestoneError(errorText(error, "Unable to load project milestones.")); });

    void taskInteractionsService.listComments(organizationId, task.projectId, task.id)
      .then((items) => { if (!cancelled) setComments(items); })
      .catch((error: unknown) => { if (!cancelled) setCommentsError(errorText(error, "Unable to load comments.")); })
      .finally(() => { if (!cancelled) setCommentsLoading(false); });

    void taskService.getSubtasks(organizationId, task.projectId, task.id)
      .then((items) => { if (!cancelled) setSubtasks(items); })
      .catch((error: unknown) => { if (!cancelled) setSubtasksError(errorText(error, "Unable to load subtasks.")); })
      .finally(() => { if (!cancelled) setSubtasksLoading(false); });

    void taskInteractionsService.listAttachments(organizationId, task.projectId, task.id)
      .then((items) => { if (!cancelled) setAttachments(items); })
      .catch((error: unknown) => { if (!cancelled) setAttachmentsError(errorText(error, "Unable to load attachments.")); })
      .finally(() => { if (!cancelled) setAttachmentsLoading(false); });

    return () => { cancelled = true; };
  }, [organizationId, task.id, task.projectId]);

  async function saveTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingTask(true);
    setTaskError("");
    try {
      const updated = await taskService.updateTask(
        organizationId,
        currentTask.projectId,
        currentTask.id,
        {
          title: title.trim(),
          description: description.trim() || null,
          status,
          priority,
          assigneeId: assigneeId || null,
          dueDate: dueDate || null,
          milestoneId: milestoneId || null,
          expectedVersion: currentTask.version,
        },
      );
      setCurrentTask(updated);
      onTaskUpdated(updated);
      setTaskError("");
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        try {
          const freshTask = await taskService.getTask(organizationId, currentTask.projectId, currentTask.id);
          setCurrentTask(freshTask);
          onTaskUpdated(freshTask);
          setTitle(freshTask.title);
          setDescription(freshTask.description ?? "");
          setStatus(freshTask.status);
          setPriority(freshTask.priority);
          setAssigneeId(freshTask.assigneeId ?? "");
          setDueDate(freshTask.dueDate?.slice(0, 10) ?? "");
          setMilestoneId(freshTask.milestoneId ?? "");
          setTaskError("This task was updated by someone else. The latest version is loaded; review it and save your changes again.");
        } catch (reloadError) {
          setTaskError(`${errorText(error, "The task changed elsewhere.")} Could not reload the latest version: ${errorText(reloadError, "reload failed")}`);
        }
      } else {
        setTaskError(errorText(error, "Unable to update task."));
      }
    } finally {
      setSavingTask(false);
    }
  }

  async function addComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = commentText.trim();
    if (!content) return;
    setPostingComment(true);
    setCommentsError("");
    try {
      await taskInteractionsService.createComment(organizationId, currentTask.projectId, currentTask.id, content);
      setCommentText("");
      setComments(await taskInteractionsService.listComments(organizationId, currentTask.projectId, currentTask.id));
    } catch (error) {
      setCommentsError(errorText(error, "Unable to add comment."));
    } finally {
      setPostingComment(false);
    }
  }

  async function addSubtask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (subtaskTitle.trim().length < 2) {
      setSubtasksError("Subtask title must contain at least 2 characters.");
      return;
    }
    setCreatingSubtask(true);
    setSubtasksError("");
    try {
      await taskService.createSubtask(organizationId, currentTask.projectId, currentTask.id, { title: subtaskTitle.trim() });
      setSubtaskTitle("");
      setSubtasks(await taskService.getSubtasks(organizationId, currentTask.projectId, currentTask.id));
    } catch (error) {
      setSubtasksError(errorText(error, "Unable to create subtask."));
    } finally {
      setCreatingSubtask(false);
    }
  }

  async function uploadFile(file?: File) {
    if (!file) return;
    if (file.size === 0 || file.size > maxAttachmentBytes) {
      setAttachmentsError("Choose a file larger than 0 bytes and no larger than 10 MiB.");
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    setAttachmentsError("");
    try {
      await taskInteractionsService.uploadAttachment(
        organizationId,
        currentTask.projectId,
        currentTask.id,
        file,
        setUploadProgress,
      );
      setAttachments(await taskInteractionsService.listAttachments(organizationId, currentTask.projectId, currentTask.id));
    } catch (error) {
      setAttachmentsError(errorText(error, "Unable to upload attachment."));
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  async function downloadFile(attachment: TaskAttachment) {
    setAttachmentsError("");
    try {
      const blob = await taskInteractionsService.downloadAttachment(
        organizationId,
        currentTask.projectId,
        currentTask.id,
        attachment.id,
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setAttachmentsError(errorText(error, "Unable to download attachment."));
    }
  }

  async function removeFile(attachment: TaskAttachment) {
    if (!window.confirm(`Delete "${attachment.fileName}"?`)) return;
    setAttachmentsError("");
    try {
      await taskInteractionsService.deleteAttachment(
        organizationId,
        currentTask.projectId,
        currentTask.id,
        attachment.id,
      );
      setAttachments((items) => items.filter((item) => item.id !== attachment.id));
    } catch (error) {
      setAttachmentsError(errorText(error, "Unable to delete attachment."));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 md:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingTask && !uploading) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="task-details-title" className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl md:p-7">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-violet-600">Task details · {projectName}</p>
            <h2 id="task-details-title" className="mt-1 truncate text-xl font-semibold text-slate-900">{currentTask.title}</h2>
          </div>
          <button type="button" aria-label="Close task details" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={19} /></button>
        </div>

        {taskError && <p role="alert" className="mb-4 flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={16} className="mt-0.5 shrink-0" />{taskError}</p>}

        <form onSubmit={saveTask} className="grid gap-4 rounded-xl border border-slate-200 p-4 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700 md:col-span-2">Title
            <input required minLength={2} maxLength={200} disabled={!canWrite} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">Description
            <textarea maxLength={5000} rows={3} disabled={!canWrite} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700">Status
            <select disabled={!canWrite} value={status} onChange={(event) => setStatus(event.target.value as TaskStatus)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2">
              {statuses.map((item) => <option key={item} value={item}>{item.replace(/_/g, " ")}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Priority
            <select disabled={!canWrite} value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2">
              {priorities.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Assignee
            <select disabled={!canWrite} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2">
              <option value="">Unassigned</option>
              {members.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.email}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Due date
            <input type="date" disabled={!canWrite} value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700">Milestone
            <select disabled={!canWrite} value={milestoneId} onChange={(event) => setMilestoneId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2">
              <option value="">No milestone</option>
              {milestones.map((milestone) => <option key={milestone.id} value={milestone.id}>{milestone.title}</option>)}
            </select>
            {milestoneError && <span className="mt-1 block text-xs text-amber-700">{milestoneError}</span>}
          </label>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 md:col-span-2">
            <span>Assignee: {assignee ? `${assignee.name} (${assignee.email})` : "Unassigned"}</span>
            <span>Created {new Date(currentTask.createdAt).toLocaleString()}</span>
            <span>Updated {new Date(currentTask.updatedAt).toLocaleString()}</span>
          </div>
          {canWrite && (
            <div className="flex justify-end md:col-span-2">
              <button type="submit" disabled={savingTask} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
                {savingTask && <Loader2 size={15} className="animate-spin" />} Save task
              </button>
            </div>
          )}
          {!canWrite && <p className="text-xs text-slate-500 md:col-span-2">Auditor access is read-only.</p>}
        </form>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-800">Subtasks</h3>
            {parentTaskLabel && <p className="mt-2 text-xs text-slate-500">Parent task: {parentTaskLabel}</p>}
            {subtasksError && <p role="alert" className="mt-3 text-sm text-red-600">{subtasksError}</p>}
            {subtasksLoading ? <p className="mt-3 text-sm text-slate-400">Loading subtasks...</p> : subtasks.length === 0 ? <p className="mt-3 text-sm text-slate-400">No subtasks yet.</p> : (
              <ul className="mt-3 divide-y divide-slate-100">
                {subtasks.map((subtask) => <li key={subtask.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{subtask.title}</span><span className="text-xs text-slate-400">{subtask.status.replace(/_/g, " ")}</span></li>)}
              </ul>
            )}
            {canWrite && (
              <form onSubmit={addSubtask} className="mt-3 flex gap-2">
                <input value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} minLength={2} maxLength={200} placeholder="New subtask" className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                <button type="submit" disabled={creatingSubtask || subtaskTitle.trim().length < 2} aria-label="Create subtask" className="rounded-lg bg-violet-600 p-2 text-white disabled:opacity-50">
                  {creatingSubtask ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                </button>
              </form>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-800">Attachments</h3>
            {attachmentsError && <p role="alert" className="mt-3 text-sm text-red-600">{attachmentsError}</p>}
            {attachmentsLoading ? <p className="mt-3 text-sm text-slate-400">Loading attachments...</p> : attachments.length === 0 ? <p className="mt-3 text-sm text-slate-400">No attachments yet.</p> : (
              <ul className="mt-3 divide-y divide-slate-100">
                {attachments.map((attachment) => (
                  <li key={attachment.id} className="flex items-center gap-2 py-2">
                    <Paperclip size={15} className="shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-700">{attachment.fileName}</p>
                      <p className="text-xs text-slate-400">{attachment.mimeType} · {formatBytes(attachment.sizeBytes)} · {new Date(attachment.createdAt).toLocaleDateString()}</p>
                    </div>
                    <button type="button" onClick={() => void downloadFile(attachment)} aria-label={`Download ${attachment.fileName}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Download size={15} /></button>
                    {canWrite && <button type="button" onClick={() => void removeFile(attachment)} aria-label={`Delete ${attachment.fileName}`} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>}
                  </li>
                ))}
              </ul>
            )}
            {canWrite && (
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                {uploading ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                {uploading ? "Uploading..." : "Upload file"}
                <input type="file" disabled={uploading} className="sr-only" onChange={(event) => { void uploadFile(event.target.files?.[0]); event.currentTarget.value = ""; }} />
              </label>
            )}
            {uploading && <div className="mt-3" aria-live="polite">
              <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full bg-violet-500 ${uploadProgress === null ? "w-1/3 animate-pulse" : ""}`} style={uploadProgress === null ? undefined : { width: `${uploadProgress}%` }} /></div>
              <p className="mt-1 text-xs text-slate-500">{uploadProgress === null ? "Uploading..." : `${uploadProgress}% uploaded`}</p>
            </div>}
            <p className="mt-2 text-xs text-slate-400">Maximum file size: 10 MiB. Access is checked by the server.</p>
          </section>
        </div>

        <section className="mt-5 rounded-xl border border-slate-200 p-4">
          <h3 className="font-semibold text-slate-800">Comments</h3>
          {commentsError && <p role="alert" className="mt-3 text-sm text-red-600">{commentsError}</p>}
          {commentsLoading ? <p className="mt-3 text-sm text-slate-400">Loading comments...</p> : comments.length === 0 ? <p className="mt-3 text-sm text-slate-400">No comments yet.</p> : (
            <ul className="mt-3 space-y-3">
              {comments.map((comment) => <li key={comment.id} className="rounded-lg bg-slate-50 p-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-700">{comment.author?.name || comment.author?.email || "Workspace member"}</p>
                  <time className="text-xs text-slate-400" dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleString()}</time>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{comment.content}</p>
              </li>)}
            </ul>
          )}
          {canWrite && (
            <form onSubmit={addComment} className="mt-4 flex items-end gap-2">
              <label className="min-w-0 flex-1 text-sm font-medium text-slate-700">Add a comment
                <textarea required maxLength={2000} rows={2} value={commentText} onChange={(event) => setCommentText(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <button type="submit" disabled={postingComment || !commentText.trim()} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {postingComment ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Post
              </button>
            </form>
          )}
          {!canWrite && <p className="mt-3 text-xs text-slate-500">Auditors can view comments but cannot add them.</p>}
        </section>
      </section>
    </div>
  );
}
