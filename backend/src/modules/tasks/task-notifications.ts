import { prisma } from "../../prisma/client.js";

const HOURS_IN_MS = 60 * 60 * 1000;
const REMINDER_LEAD_TIME_MS = 24 * HOURS_IN_MS;

function getServiceConfig() {
  const baseUrl = process.env.ANALYTICS_SERVICE_URL ?? "http://localhost:8000";
  const token = process.env.ANALYTICS_SERVICE_TOKEN;
  if (!token) throw new Error("Analytics service token is not configured");
  return { baseUrl: baseUrl.replace(/\/+$/, ""), token };
}

async function submitJob(
  path: string,
  payload: Record<string, unknown>,
  idempotencyKey: string,
) {
  const { baseUrl, token } = getServiceConfig();
  const response = await fetch(`${baseUrl}/api/v1/jobs/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
      "X-Service-Token": token,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(5_000),
  });

  if (!response.ok) {
    throw new Error(`Notification service returned HTTP ${response.status}`);
  }
}

async function cancelTaskReminders(taskId: string) {
  const { baseUrl, token } = getServiceConfig();
  const response = await fetch(
    `${baseUrl}/api/v1/jobs/reminders/${encodeURIComponent(taskId)}`,
    {
      method: "DELETE",
      headers: { "X-Service-Token": token },
      signal: AbortSignal.timeout(5_000),
    },
  );
  if (!response.ok) {
    throw new Error(`Reminder service returned HTTP ${response.status}`);
  }
}

async function getAssigneeEmail(assigneeId: string) {
  const user = await prisma.user.findUnique({
    where: { id: assigneeId },
    select: { email: true },
  });
  if (!user) throw new Error("Task assignee no longer exists");
  return user.email;
}

function reportQueueError(action: string, taskId: string, error: unknown) {
  console.error(action, {
    taskId,
    errorType: error instanceof Error ? error.name : "UnknownError",
  });
}

export async function enqueueTaskNotification(
  task: {
    id: string;
    title: string;
    assigneeId: string | null;
    version: number;
  },
  message: string,
) {
  if (!task.assigneeId) return;

  try {
    const recipient = await getAssigneeEmail(task.assigneeId);
    await submitJob(
      "notifications",
      {
        recipient,
        subject: "WorkSphere task update",
        text: `${message}: ${task.title}`,
      },
      `task-notification:${task.id}:${task.version}:${message}`,
    );
  } catch (error) {
    reportQueueError("Could not enqueue task notification", task.id, error);
  }
}

export async function rescheduleTaskReminder(task: {
  id: string;
  title: string;
  status: string;
  assigneeId: string | null;
  dueDate: Date | null;
  version: number;
}) {
  try {
    await cancelTaskReminders(task.id);

    if (
      !task.assigneeId ||
      !task.dueDate ||
      task.status === "COMPLETED"
    ) {
      return;
    }

    const recipient = await getAssigneeEmail(task.assigneeId);
    const runAt = new Date(
      Math.max(Date.now(), task.dueDate.getTime() - REMINDER_LEAD_TIME_MS),
    );

    await submitJob(
      "reminders",
      {
        task_id: task.id,
        recipient,
        subject: "WorkSphere task due reminder",
        text: `Reminder: "${task.title}" is due ${task.dueDate.toISOString()}.`,
        run_at: runAt.toISOString(),
      },
      `task-reminder:${task.id}:${task.version}:${task.dueDate.toISOString()}:${task.assigneeId}`,
    );
  } catch (error) {
    reportQueueError("Could not schedule task reminder", task.id, error);
  }
}
