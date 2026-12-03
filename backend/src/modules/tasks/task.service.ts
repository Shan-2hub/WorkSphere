import { prisma } from "../../prisma/client.js";
import { publishRealtimeActivity } from "../realtime/activity-events.js";
import {
  enqueueTaskNotification,
  rescheduleTaskReminder,
} from "./task-notifications.js";
import {
  createTaskActivity,
  createTaskRecord,
  findActiveProject,
  findAssigneeMembership,
  findOrganizationMembership,
  findParentTask,
  findProjectMilestone,
  findSubtasks as fetchSubtasks,
  findTask as fetchTask,
  findTaskId,
  findTaskIdInTransaction,
  findTaskInTransaction,
  findTasksPage,
  updateTaskMany,
} from "./task.repository.js";
import type {
  CreateTaskInput,
  ListTasksQuery,
  UpdateTaskInput,
} from "./task.validation.js";

async function verifyMembership(organizationId: string, userId: string) {
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership) {
    throw new Error("FORBIDDEN");
  }

  return membership;
}

async function verifyAssignee(
  organizationId: string,
  assigneeId?: string | null,
) {
  if (!assigneeId) return;

  const membership = await findAssigneeMembership(organizationId, assigneeId);

  if (!membership) {
    throw new Error("ASSIGNEE_NOT_IN_ORGANIZATION");
  }
}

async function verifyMilestone(
  organizationId: string,
  projectId: string,
  milestoneId?: string | null,
) {
  if (!milestoneId) return;
  const milestone = await findProjectMilestone(
    organizationId,
    projectId,
    milestoneId,
  );
  if (!milestone) {
    throw new Error("MILESTONE_NOT_FOUND");
  }
}

export async function createTask(
  organizationId: string,
  projectId: string,
  userId: string,
  input: CreateTaskInput,
  parentTaskId?: string,
) {
  const membership = await verifyMembership(organizationId, userId);
  if (membership.role === "AUDITOR") {
    throw new Error("FORBIDDEN");
  }
  await verifyAssignee(organizationId, input.assigneeId);

  const project = await findActiveProject(organizationId, projectId);

  if (!project) {
    throw new Error("PROJECT_NOT_FOUND");
  }
  await verifyMilestone(organizationId, projectId, input.milestoneId);

  if (parentTaskId) {
    const parentTask = await findParentTask(
      organizationId,
      projectId,
      parentTaskId,
    );

    if (!parentTask) {
      throw new Error("PARENT_TASK_NOT_FOUND");
    }
  }

  const task = await prisma.$transaction(async (tx) => {
    const task = await createTaskRecord(tx, {
      organizationId,
      projectId,
      title: input.title,
      description: input.description,
      priority: input.priority,
      assigneeId: input.assigneeId,
      dueDate: input.dueDate,
      milestoneId: input.milestoneId,
      createdById: userId,
      parentTaskId,
    });

    const activity = await createTaskActivity(tx, {
      organizationId,
      actorId: userId,
      action: "TASK_CREATED",
      entityType: "TASK",
      entityId: task.id,
      metadata: { title: task.title, projectId, parentTaskId },
    });
    await publishRealtimeActivity(tx, activity);

    return task;
  });

  if (task.assigneeId) {
    await enqueueTaskNotification(task, "Task assigned");
  }
  if (task.assigneeId && task.dueDate) {
    await rescheduleTaskReminder(task);
  }

  return task;
}

export async function listTasks(
  organizationId: string,
  projectId: string,
  userId: string,
  query: ListTasksQuery,
) {
  await verifyMembership(organizationId, userId);

  const where = {
    organizationId,
    projectId,
    project: { organizationId },
  };
  const skip = (query.page - 1) * query.limit;
  const [tasks, total] = await findTasksPage(where, skip, query.limit);

  return {
    tasks,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getTaskById(
  organizationId: string,
  projectId: string,
  taskId: string,
  userId: string,
) {
  await verifyMembership(organizationId, userId);

  const task = await fetchTask(organizationId, projectId, taskId);

  if (!task) {
    throw new Error("TASK_NOT_FOUND");
  }

  return task;
}

export async function listSubtasks(
  organizationId: string,
  projectId: string,
  taskId: string,
  userId: string,
) {
  await verifyMembership(organizationId, userId);

  const parentTask = await findTaskId(organizationId, projectId, taskId);

  if (!parentTask) {
    throw new Error("TASK_NOT_FOUND");
  }

  return fetchSubtasks(organizationId, projectId, taskId);
}

export async function updateTask(
  organizationId: string,
  projectId: string,
  taskId: string,
  userId: string,
  input: UpdateTaskInput,
) {
  const membership = await verifyMembership(organizationId, userId);
  if (membership.role === "AUDITOR") {
    throw new Error("FORBIDDEN");
  }
  await verifyAssignee(organizationId, input.assigneeId);
  await verifyMilestone(organizationId, projectId, input.milestoneId);

  const { expectedVersion, ...updateData } = input;

  const updatedTask = await prisma.$transaction(async (tx) => {
    const result = await updateTaskMany(tx, {
      id: taskId,
      organizationId,
      projectId,
      version: expectedVersion,
    }, {
      ...updateData,
      version: { increment: 1 },
    });

    if (result.count === 0) {
      const existingTask = await findTaskIdInTransaction(
        tx,
        organizationId,
        projectId,
        taskId,
      );

      if (!existingTask) {
        throw new Error("TASK_NOT_FOUND");
      }

      throw new Error("TASK_VERSION_CONFLICT");
    }

    const updatedTask = await findTaskInTransaction(
      tx,
      organizationId,
      projectId,
      taskId,
    );

    const activity = await createTaskActivity(tx, {
      organizationId,
      actorId: userId,
      action: "TASK_UPDATED",
      entityType: "TASK",
      entityId: taskId,
      metadata: { updatedFields: Object.keys(updateData) },
    });
    await publishRealtimeActivity(tx, activity);

    return updatedTask;
  });

  if (updatedTask) {
    const reminderChanged =
      "assigneeId" in updateData ||
      "dueDate" in updateData ||
      "status" in updateData;
    if (reminderChanged) {
      await rescheduleTaskReminder(updatedTask);
    }
    if ("assigneeId" in updateData || "status" in updateData) {
      await enqueueTaskNotification(updatedTask, "Task details updated");
    }
  }

  return updatedTask;
}