import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";

type DbClient = Prisma.TransactionClient;

export function findOrganizationMembership(
  organizationId: string,
  userId: string,
) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
}

export function findOrganization(organizationId: string) {
  return prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, isArchived: true },
  });
}

export function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
}

export function findMembershipForUser(organizationId: string, userId: string) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
}

export function findPendingInvitation(organizationId: string, email: string) {
  return prisma.invitation.findFirst({
    where: { organizationId, invitedEmail: email, status: "PENDING" },
  });
}

export function findInvitationById(organizationId: string, invitationId: string) {
  return prisma.invitation.findFirst({
    where: { id: invitationId, organizationId },
  });
}

export function findInvitationByToken(db: DbClient, tokenHash: string) {
  return db.invitation.findUnique({ where: { tokenHash } });
}

export function findAcceptingUser(db: DbClient, userId: string) {
  return db.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
}

export function findMembershipForUserInTransaction(
  db: DbClient,
  organizationId: string,
  userId: string,
) {
  return db.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
}

export function findInvitationOrganization(db: DbClient, organizationId: string) {
  return db.organization.findUnique({
    where: { id: organizationId },
    select: { isArchived: true },
  });
}

export function updateInvitation(
  db: DbClient,
  invitationId: string,
  data: Prisma.InvitationUncheckedUpdateInput,
) {
  return db.invitation.update({ where: { id: invitationId }, data });
}

export function createInvitation(
  db: DbClient,
  data: Prisma.InvitationUncheckedCreateInput,
) {
  return db.invitation.create({ data });
}

export function createInvitationMembership(
  db: DbClient,
  data: Prisma.MembershipUncheckedCreateInput,
) {
  return db.membership.create({ data });
}

export function createInvitationActivity(
  db: DbClient,
  data: Prisma.ActivityLogUncheckedCreateInput,
) {
  return db.activityLog.create({ data });
}

export function findInvitations(
  where: Prisma.InvitationWhereInput,
  skip: number,
  take: number,
) {
  return prisma.invitation.findMany({
    where,
    skip,
    take,
    orderBy: { createdAt: "desc" },
    include: {
      invitedBy: { select: { id: true, name: true, email: true } },
      invitedUser: { select: { id: true, name: true, email: true } },
    },
  });
}

export function countInvitations(where: Prisma.InvitationWhereInput) {
  return prisma.invitation.count({ where });
}

export function findInvitationPage(
  where: Prisma.InvitationWhereInput,
  skip: number,
  take: number,
) {
  return prisma.$transaction([
    findInvitations(where, skip, take),
    countInvitations(where),
  ]);
}
