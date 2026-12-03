import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";

type DbClient = Prisma.TransactionClient;

export function findOrganizationMembership(organizationId: string, userId: string) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
}

export function findTaskInProject(
  organizationId: string,
  projectId: string,
  taskId: string,
) {
  return prisma.task.findFirst({
    where: {
      id: taskId,
      organizationId,
      projectId,
      project: { organizationId },
    },
  });
}

export function createCommentRecord(
  db: DbClient,
  data: Prisma.CommentUncheckedCreateInput,
) {
  return db.comment.create({
    data,
    include: { author: { select: { id: true, name: true, email: true } } },
  });
}

export function createCommentActivity(
  db: DbClient,
  data: Prisma.ActivityLogUncheckedCreateInput,
) {
  return db.activityLog.create({ data });
}

export function findTaskComments(organizationId: string, taskId: string) {
  return prisma.comment.findMany({
    where: { organizationId, taskId },
    orderBy: { createdAt: "asc" },
    include: { author: { select: { id: true, name: true, email: true } } },
  });
}
