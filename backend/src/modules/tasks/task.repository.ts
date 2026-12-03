import { ProjectStatus, type Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";

type DbClient = Prisma.TransactionClient;

export function findOrganizationMembership(organizationId: string, userId: string) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
}

export function findAssigneeMembership(organizationId: string, userId: string) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
}

export function findActiveProject(organizationId: string, projectId: string) {
  return prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId,
      status: { not: ProjectStatus.ARCHIVED },
      organization: { isArchived: false },
    },
  });
}

export function findParentTask(
  organizationId: string,
  projectId: string,
  parentTaskId: string,
) {
  return prisma.task.findFirst({
    where: {
      id: parentTaskId,
      organizationId,
      projectId,
      parentTaskId: null,
    },
    select: { id: true },
  });
}

export function findProjectMilestone(
  organizationId: string,
  projectId: string,
  milestoneId: string,
) {
  return prisma.milestone.findFirst({
    where: { id: milestoneId, organizationId, projectId },
    select: { id: true },
  });
}

export function createTaskRecord(
  db: DbClient,
  data: Prisma.TaskUncheckedCreateInput,
) {
  return db.task.create({ data });
}

export function createTaskActivity(
  db: DbClient,
  data: Prisma.ActivityLogUncheckedCreateInput,
) {
  return db.activityLog.create({ data });
}

export function findTasks(
  where: Prisma.TaskWhereInput,
  skip: number,
  take: number,
) {
  return prisma.task.findMany({
    where,
    skip,
    take,
    orderBy: { createdAt: "desc" },
  });
}

export function countTasks(where: Prisma.TaskWhereInput) {
  return prisma.task.count({ where });
}

export function findTasksPage(
  where: Prisma.TaskWhereInput,
  skip: number,
  take: number,
) {
  return prisma.$transaction([findTasks(where, skip, take), countTasks(where)]);
}

export function findTask(
  organizationId: string,
  projectId: string,
  taskId: string,
) {
  return prisma.task.findFirst({
    where: { id: taskId, organizationId, projectId },
    include: {
      comments: { orderBy: { createdAt: "asc" } },
      subtasks: { orderBy: { createdAt: "asc" } },
    },
  });
}

export function findTaskId(
  organizationId: string,
  projectId: string,
  taskId: string,
) {
  return prisma.task.findFirst({
    where: { id: taskId, organizationId, projectId },
    select: { id: true },
  });
}

export function findSubtasks(
  organizationId: string,
  projectId: string,
  parentTaskId: string,
) {
  return prisma.task.findMany({
    where: { organizationId, projectId, parentTaskId },
    orderBy: { createdAt: "asc" },
  });
}

export function updateTaskMany(
  db: DbClient,
  where: Prisma.TaskWhereInput,
  data: Prisma.TaskUpdateManyMutationInput,
) {
  return db.task.updateMany({ where, data });
}

export function findTaskIdInTransaction(
  db: DbClient,
  organizationId: string,
  projectId: string,
  taskId: string,
) {
  return db.task.findFirst({
    where: { id: taskId, organizationId, projectId },
    select: { id: true },
  });
}

export function findTaskInTransaction(
  db: DbClient,
  organizationId: string,
  projectId: string,
  taskId: string,
) {
  return db.task.findFirst({
    where: { id: taskId, organizationId, projectId },
  });
}
