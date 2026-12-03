import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";

type DbClient = Prisma.TransactionClient;

export function findOrganizationMembership(organizationId: string, userId: string) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    include: { organization: true },
  });
}

export function findProject(organizationId: string, projectId: string) {
  return prisma.project.findFirst({ where: { id: projectId, organizationId } });
}

export function createProjectRecord(
  db: DbClient,
  data: Prisma.ProjectUncheckedCreateInput,
) {
  return db.project.create({ data });
}

export function createProjectActivity(
  db: DbClient,
  data: Prisma.ActivityLogUncheckedCreateInput,
) {
  return db.activityLog.create({ data });
}

export function findProjects(where: Prisma.ProjectWhereInput, skip: number, take: number) {
  return prisma.project.findMany({
    where,
    skip,
    take,
    orderBy: { createdAt: "desc" },
  });
}

export function countProjects(where: Prisma.ProjectWhereInput) {
  return prisma.project.count({ where });
}

export function findProjectsPage(
  where: Prisma.ProjectWhereInput,
  skip: number,
  take: number,
) {
  return prisma.$transaction([
    findProjects(where, skip, take),
    countProjects(where),
  ]);
}

export function updateProjectRecord(
  db: DbClient,
  projectId: string,
  data: Prisma.ProjectUpdateInput,
) {
  return db.project.update({ where: { id: projectId }, data });
}
