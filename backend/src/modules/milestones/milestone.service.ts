import { prisma } from "../../prisma/client.js";
import {
  createMilestoneActivity,
  createMilestoneRecord,
  deleteMilestoneRecord,
  findMilestone,
  findMilestoneId,
  findMilestones,
  findOrganizationMembership,
  findOrganizationProject,
  updateMilestoneRecord,
} from "./milestone.repository.js";
import type {
  CreateMilestoneInput,
  UpdateMilestoneInput,
} from "./milestone.validation.js";

async function verifyProjectAccess(
  userId: string,
  organizationId: string,
  projectId: string,
) {
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  const project = await findOrganizationProject(organizationId, projectId);

  if (!project) {
    throw new Error("PROJECT_NOT_FOUND");
  }

  return membership;
}

export async function createMilestone(
  userId: string,
  organizationId: string,
  projectId: string,
  data: CreateMilestoneInput,
) {
  const membership = await verifyProjectAccess(
    userId,
    organizationId,
    projectId,
  );

  if (!["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(membership.role)) {
    throw new Error("FORBIDDEN");
  }

  return prisma.$transaction(async (tx) => {
    const milestone = await createMilestoneRecord(tx, {
      organizationId,
      projectId,
      title: data.title,
      description: data.description,
      dueDate: data.dueDate,
      createdById: userId,
    });

    await createMilestoneActivity(tx, {
      organizationId,
      actorId: userId,
      action: "MILESTONE_CREATED",
      entityType: "MILESTONE",
      entityId: milestone.id,
      metadata: { projectId, title: milestone.title },
    });

    return milestone;
  });
}

export async function getProjectMilestones(
  userId: string,
  organizationId: string,
  projectId: string,
) {
  await verifyProjectAccess(userId, organizationId, projectId);

  return findMilestones(organizationId, projectId);
}

export async function getMilestoneById(
  userId: string,
  organizationId: string,
  projectId: string,
  milestoneId: string,
) {
  await verifyProjectAccess(userId, organizationId, projectId);

  const milestone = await findMilestone(
    organizationId,
    projectId,
    milestoneId,
  );

  if (!milestone) {
    throw new Error("MILESTONE_NOT_FOUND");
  }

  return milestone;
}

export async function updateMilestone(
  userId: string,
  organizationId: string,
  projectId: string,
  milestoneId: string,
  data: UpdateMilestoneInput,
) {
  const membership = await verifyProjectAccess(
    userId,
    organizationId,
    projectId,
  );

  if (!["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(membership.role)) {
    throw new Error("FORBIDDEN");
  }

  const milestone = await findMilestoneId(
    organizationId,
    projectId,
    milestoneId,
  );

  if (!milestone) {
    throw new Error("MILESTONE_NOT_FOUND");
  }

  return prisma.$transaction(async (tx) => {
    const updatedMilestone = await updateMilestoneRecord(
      tx,
      milestoneId,
      data,
    );

    await createMilestoneActivity(tx, {
      organizationId,
      actorId: userId,
      action: "MILESTONE_UPDATED",
      entityType: "MILESTONE",
      entityId: milestoneId,
      metadata: { updatedFields: Object.keys(data) },
    });

    return updatedMilestone;
  });
}

export async function deleteMilestone(
  userId: string,
  organizationId: string,
  projectId: string,
  milestoneId: string,
) {
  const membership = await verifyProjectAccess(
    userId,
    organizationId,
    projectId,
  );

  if (membership.role !== "OWNER") {
    throw new Error("FORBIDDEN");
  }

  const milestone = await findMilestoneId(
    organizationId,
    projectId,
    milestoneId,
  );

  if (!milestone) {
    throw new Error("MILESTONE_NOT_FOUND");
  }

  return prisma.$transaction(async (tx) => {
    const deletedMilestone = await deleteMilestoneRecord(tx, milestoneId);

    await createMilestoneActivity(tx, {
      organizationId,
      actorId: userId,
      action: "MILESTONE_DELETED",
      entityType: "MILESTONE",
      entityId: milestoneId,
      metadata: { title: deletedMilestone.title },
    });

    return deletedMilestone;
  });
}