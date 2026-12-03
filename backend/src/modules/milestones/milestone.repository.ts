import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";

type DbClient = Prisma.TransactionClient;

export function findOrganizationMembership(organizationId: string, userId: string) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { role: true },
  });
}

export function findOrganizationProject(organizationId: string, projectId: string) {
  return prisma.project.findFirst({
    where: { id: projectId, organizationId, organization: { isArchived: false } },
    select: { id: true },
  });
}

export function createMilestoneRecord(
  db: DbClient,
  data: Prisma.MilestoneUncheckedCreateInput,
) {
  return db.milestone.create({ data });
}

export function findMilestones(organizationId: string, projectId: string) {
  return prisma.milestone.findMany({
    where: { organizationId, projectId },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });
}

export function findMilestone(
  organizationId: string,
  projectId: string,
  milestoneId: string,
) {
  return prisma.milestone.findFirst({
    where: { id: milestoneId, organizationId, projectId },
  });
}

export function findMilestoneId(
  organizationId: string,
  projectId: string,
  milestoneId: string,
) {
  return prisma.milestone.findFirst({
    where: { id: milestoneId, organizationId, projectId },
    select: { id: true },
  });
}

export function updateMilestoneRecord(
  db: DbClient,
  milestoneId: string,
  data: Prisma.MilestoneUpdateInput,
) {
  return db.milestone.update({ where: { id: milestoneId }, data });
}

export function deleteMilestoneRecord(db: DbClient, milestoneId: string) {
  return db.milestone.delete({ where: { id: milestoneId } });
}

export function createMilestoneActivity(
  db: DbClient,
  data: Prisma.ActivityLogUncheckedCreateInput,
) {
  return db.activityLog.create({ data });
}
