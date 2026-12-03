import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";

type DbClient = Prisma.TransactionClient;

export function findOrganizationMembership(organizationId: string, userId: string) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
}

export function findTeam(organizationId: string, teamId: string) {
  return prisma.team.findFirst({ where: { id: teamId, organizationId } });
}

export function findTeamMember(teamId: string, userId: string) {
  return prisma.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } } });
}

export function findOrganizationMembershipForMember(organizationId: string, userId: string) {
  return prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
}

export function countTeamLeads(teamId: string) {
  return prisma.teamMember.count({ where: { teamId, role: "LEAD" } });
}

export function createTeamRecord(db: DbClient, data: Prisma.TeamUncheckedCreateInput) {
  return db.team.create({ data });
}

export function createTeamMemberRecord(
  db: DbClient,
  data: Prisma.TeamMemberUncheckedCreateInput,
  includeUser = false,
) {
  return db.teamMember.create({
    data,
    ...(includeUser
      ? { include: { user: { select: { id: true, name: true, email: true } } } }
      : {}),
  });
}

export function createTeamActivity(db: DbClient, data: Prisma.ActivityLogUncheckedCreateInput) {
  return db.activityLog.create({ data });
}

export function findCreatedTeam(db: DbClient, teamId: string) {
  return db.team.findUnique({
    where: { id: teamId },
    include: {
      createdBy: { select: { id: true, name: true, email: true } },
      members: { select: { userId: true, role: true } },
      _count: { select: { members: true } },
    },
  });
}

export function findTeams(organizationId: string) {
  return prisma.team.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: { select: { id: true, name: true, email: true } },
      members: { select: { userId: true, role: true } },
      _count: { select: { members: true } },
    },
  });
}

export function findTeamDetails(organizationId: string, teamId: string) {
  return prisma.team.findFirst({
    where: { id: teamId, organizationId },
    include: {
      createdBy: { select: { id: true, name: true, email: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { joinedAt: "asc" },
      },
    },
  });
}

export function updateTeamRecord(
  db: DbClient,
  teamId: string,
  data: Prisma.TeamUpdateInput,
) {
  return db.team.update({ where: { id: teamId }, data });
}

export function deleteTeamRecord(db: DbClient, teamId: string) {
  return db.team.delete({ where: { id: teamId } });
}

export function updateTeamMemberRecord(
  db: DbClient,
  teamId: string,
  userId: string,
  role: Prisma.TeamMemberUpdateInput["role"],
) {
  return db.teamMember.update({
    where: { teamId_userId: { teamId, userId } },
    data: { role },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
}

export function deleteTeamMemberRecord(db: DbClient, teamId: string, userId: string) {
  return db.teamMember.delete({ where: { teamId_userId: { teamId, userId } } });
}
