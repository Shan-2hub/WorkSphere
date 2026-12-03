import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("../../prisma/client.js", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUnique,
    },
  },
}));

import {
  enqueueTaskNotification,
  rescheduleTaskReminder,
} from "./task-notifications.js";

beforeEach(() => {
  process.env.ANALYTICS_SERVICE_TOKEN = "test-service-token";
  process.env.ANALYTICS_SERVICE_URL = "http://analytics.test/";
  mocks.findUnique.mockResolvedValue({ email: "assignee@example.test" });
  mocks.fetch.mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.ANALYTICS_SERVICE_TOKEN;
  delete process.env.ANALYTICS_SERVICE_URL;
});

describe("task notification queue client", () => {
  it("enqueues an idempotent email for an assigned task", async () => {
    await enqueueTaskNotification(
      {
        id: "task-1",
        title: "Prepare report",
        assigneeId: "user-1",
        version: 3,
      },
      "Task assigned",
    );

    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: { email: true },
    });
    expect(mocks.fetch).toHaveBeenCalledOnce();
    const [url, options] = mocks.fetch.mock.calls[0];
    expect(url).toBe("http://analytics.test/api/v1/jobs/notifications");
    expect(options.headers["Idempotency-Key"]).toBe(
      "task-notification:task-1:3:Task assigned",
    );
    expect(JSON.parse(options.body)).toMatchObject({
      recipient: "assignee@example.test",
      subject: "WorkSphere task update",
    });
  });

  it("schedules reminders 24 hours before the due date", async () => {
    const dueDate = new Date(Date.now() + 48 * 60 * 60 * 1000);
    await rescheduleTaskReminder({
      id: "task-2",
      title: "Review launch plan",
      status: "IN_PROGRESS",
      assigneeId: "user-2",
      dueDate,
      version: 4,
    });

    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(mocks.fetch.mock.calls[0][0]).toBe(
      "http://analytics.test/api/v1/jobs/reminders/task-2",
    );
    const [url, options] = mocks.fetch.mock.calls[1];
    expect(url).toBe("http://analytics.test/api/v1/jobs/reminders");
    const payload = JSON.parse(options.body);
    expect(payload.task_id).toBe("task-2");
    expect(payload.recipient).toBe("assignee@example.test");
    expect(new Date(payload.run_at).getTime()).toBeCloseTo(
      dueDate.getTime() - 24 * 60 * 60 * 1000,
      -1,
    );
  });

  it("cancels reminders for completed or unassigned tasks", async () => {
    await rescheduleTaskReminder({
      id: "task-3",
      title: "Finished work",
      status: "COMPLETED",
      assigneeId: "user-3",
      dueDate: new Date(Date.now() + 60_000),
      version: 2,
    });

    expect(mocks.fetch).toHaveBeenCalledOnce();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
