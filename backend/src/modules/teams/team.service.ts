import { prisma } from "../../prisma/client";
import {
  countTeamLeads,
  createTeamActivity,
  createTeamMemberRecord,
  createTeamRecord,
  deleteTeamMemberRecord,
  deleteTeamRecord,
  findCreatedTeam,
  findOrganizationMembership,
  findOrganizationMembershipForMember,
  findTeam,
  findTeamDetails,
  findTeamMember,
  findTeams,
  updateTeamMemberRecord,
  updateTeamRecord,
} from "./team.repository";
import {
  CreateTeamInput,
  UpdateTeamInput,
  AddTeamMemberInput,
  UpdateTeamMemberRoleInput,
} from "./team.validation";

async function verifyOrganizationMembership(
  organizationId: string,
  userId: string,
) {
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership) throw new Error("FORBIDDEN");

  return membership;
}

async function verifyTeam(
  organizationId: string,
  teamId: string,
) {
  const team = await findTeam(organizationId, teamId);

  if (!team) throw new Error("TEAM_NOT_FOUND");

  return team;
}

async function verifyOrganizationAdmin(
  organizationId: string,
  userId: string,
) {
  const membership = await verifyOrganizationMembership(
    organizationId,
    userId,
  );

  if (membership.role === "AUDITOR") {
    throw new Error("FORBIDDEN");
  }

  if (!["OWNER", "ADMIN"].includes(membership.role)) {
    throw new Error("ADMIN_REQUIRED");
  }

  return membership;
}

async function verifyTeamManager(
  organizationId: string,
  teamId: string,
  userId: string,
) {
  const membership = await verifyOrganizationMembership(
    organizationId,
    userId,
  );

  if (membership.role === "AUDITOR") {
    throw new Error("FORBIDDEN");
  }

  if (["OWNER", "ADMIN"].includes(membership.role)) {
    return;
  }

  const teamMember = await findTeamMember(teamId, userId);

  if (!teamMember || teamMember.role !== "LEAD") {
    throw new Error("TEAM_MANAGER_REQUIRED");
  }
}

export async function createTeam(
  organizationId: string,
  userId: string,
  input: CreateTeamInput,
) {
  await verifyOrganizationAdmin(organizationId, userId);

  return prisma.$transaction(async (tx) => {
    const team = await createTeamRecord(tx, {
      organizationId,
      name: input.name,
      description: input.description,
      createdById: userId,
    });

    // Automatically assign creator as first LEAD
    await createTeamMemberRecord(tx, {
        teamId: team.id,
        userId,
        role: "LEAD",
    });

    await createTeamActivity(tx, {
        organizationId,
        actorId: userId,
        action: "TEAM_CREATED",
        entityType: "TEAM",
        entityId: team.id,
    });

    // Fetch after membership creation so member count is accurate
    return findCreatedTeam(tx, team.id);
  });
}

export async function listTeams(
  organizationId: string,
  userId: string,
) {
  await verifyOrganizationMembership(organizationId, userId);

  return findTeams(organizationId);
}

export async function getTeam(
  organizationId: string,
  teamId: string,
  userId: string,
) {
  await verifyOrganizationMembership(organizationId, userId);
  await verifyTeam(organizationId, teamId);

  return findTeamDetails(organizationId, teamId);
}

export async function updateTeam(
  organizationId: string,
  teamId: string,
  userId: string,
  input: UpdateTeamInput,
) {
  await verifyOrganizationAdmin(organizationId, userId);
  await verifyTeam(organizationId, teamId);

  return prisma.$transaction(async (tx) => {
    const team = await updateTeamRecord(tx, teamId, input);

    await createTeamActivity(tx, {
      organizationId,
      actorId: userId,
      action: "TEAM_UPDATED",
      entityType: "TEAM",
      entityId: teamId,
    });

    return team;
  });
}

export async function deleteTeam(
  organizationId: string,
  teamId: string,
  userId: string,
) {
  await verifyOrganizationAdmin(organizationId, userId);
  await verifyTeam(organizationId, teamId);

  return prisma.$transaction(async (tx) => {
    await createTeamActivity(tx, {
      organizationId,
      actorId: userId,
      action: "TEAM_DELETED",
      entityType: "TEAM",
      entityId: teamId,
    });

    await deleteTeamRecord(tx, teamId);

    return { deleted: true };
  });
}

export async function addTeamMember(
  organizationId: string,
  teamId: string,
  userId: string,
  input: AddTeamMemberInput,
) {
  await verifyTeamManager(organizationId, teamId, userId);
  await verifyTeam(organizationId, teamId);

  // Verify target user belongs to this organization
  const targetMembership = await findOrganizationMembershipForMember(
    organizationId,
    input.userId,
  );

  if (!targetMembership) {
    throw new Error("USER_NOT_IN_ORGANIZATION");
  }

  // Prevent duplicate team membership
  const existingMember = await findTeamMember(teamId, input.userId);

  if (existingMember) {
    throw new Error("TEAM_MEMBER_EXISTS");
  }

  return prisma.$transaction(async (tx) => {
    const member = await createTeamMemberRecord(tx, {
      teamId,
      userId: input.userId,
      role: input.role,
    }, true);

    await createTeamActivity(tx, {
      organizationId,
      actorId: userId,
      action: "TEAM_MEMBER_ADDED",
      entityType: "TEAM",
      entityId: teamId,
      metadata: {
        memberUserId: input.userId,
        role: input.role,
      },
    });

    return member;
  });
}

export async function updateTeamMemberRole(
  organizationId: string,
  teamId: string,
  targetUserId: string,
  userId: string,
  input: UpdateTeamMemberRoleInput,
) {
  await verifyTeamManager(organizationId, teamId, userId);
  await verifyTeam(organizationId, teamId);

  const existingMember = await findTeamMember(teamId, targetUserId);

  if (!existingMember) {
    throw new Error("TEAM_MEMBER_NOT_FOUND");
  }

  // Prevent removing/demoting the last team LEAD
  if (existingMember.role === "LEAD" && input.role !== "LEAD") {
    const leadCount = await countTeamLeads(teamId);

    if (leadCount <= 1) {
      throw new Error("LAST_TEAM_LEAD");
    }
  }

  return prisma.$transaction(async (tx) => {
    const member = await updateTeamMemberRecord(
      tx,
      teamId,
      targetUserId,
      input.role,
    );

    await createTeamActivity(tx, {
      organizationId,
      actorId: userId,
      action: "TEAM_MEMBER_ROLE_UPDATED",
      entityType: "TEAM",
      entityId: teamId,
      metadata: {
        memberUserId: targetUserId,
        role: input.role,
      },
    });

    return member;
  });
}

export async function removeTeamMember(
  organizationId: string,
  teamId: string,
  targetUserId: string,
  userId: string,
) {
  await verifyTeamManager(organizationId, teamId, userId);
  await verifyTeam(organizationId, teamId);

  const existingMember = await findTeamMember(teamId, targetUserId);

  if (!existingMember) {
    throw new Error("TEAM_MEMBER_NOT_FOUND");
  }

  if (existingMember.role === "LEAD") {
    const leadCount = await countTeamLeads(teamId);

    if (leadCount <= 1) {
      throw new Error("LAST_TEAM_LEAD");
    }
  }

  return prisma.$transaction(async (tx) => {
    await deleteTeamMemberRecord(tx, teamId, targetUserId);

    await createTeamActivity(tx, {
      organizationId,
      actorId: userId,
      action: "TEAM_MEMBER_REMOVED",
      entityType: "TEAM",
      entityId: teamId,
      metadata: {
        memberUserId: targetUserId,
      },
    });

    return { removed: true };
  });
}