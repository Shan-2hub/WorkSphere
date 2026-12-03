import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";

type DbClient = Prisma.TransactionClient;

export function createOrganization(
  db: DbClient,
  data: Prisma.OrganizationUncheckedCreateInput,
) {
  return db.organization.create({ data });
}

export function createMembership(
  db: DbClient,
  data: Prisma.MembershipUncheckedCreateInput,
) {
  return db.membership.create({ data });
}

export function findUserMemberships(userId: string) {
  return prisma.membership.findMany({
    where: { userId },
    include: { organization: true },
    orderBy: { joinedAt: "asc" },
  });
}

export function findMembershipWithOrganization(
  organizationId: string,
  userId: string,
) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    include: { organization: true },
  });
}

export function findOrganizationMembers(organizationId: string) {
  return prisma.membership.findMany({
    where: { organizationId },
    select: {
      role: true,
      joinedAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
    orderBy: { joinedAt: "asc" },
  });
}

export function updateOrganization(
  db: DbClient,
  organizationId: string,
  data: Prisma.OrganizationUpdateInput,
) {
  return db.organization.update({ where: { id: organizationId }, data });
}

export function createOrganizationActivity(
  db: DbClient,
  data: Prisma.ActivityLogUncheckedCreateInput,
) {
  return db.activityLog.create({ data });
}
