import { prisma } from "../../prisma/client.js";
import { publishRealtimeActivity } from "../realtime/activity-events.js";
import {
  createProjectActivity,
  createProjectRecord,
  findOrganizationMembership,
  findProject,
  findProjectsPage,
  updateProjectRecord,
} from "./project.repository.js";
import type {
  CreateProjectInput,
  ListProjectsQuery,
  UpdateProjectInput,
} from "./project.validation.js";

export async function createProject(
  userId: string,
  organizationId: string,
  input: CreateProjectInput
) {
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership || membership.organization.isArchived) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  if (!["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(membership.role)) {
    throw new Error("FORBIDDEN");
  }

  return prisma.$transaction(async (tx) => {
    const project = await createProjectRecord(tx, {
      organizationId,
      name: input.name,
      description: input.description,
      color: input.color,
      startDate: input.startDate,
      dueDate: input.dueDate,
      createdById: userId,
    });

    const activity = await createProjectActivity(tx, {
      organizationId,
      actorId: userId,
      action: "PROJECT_CREATED",
      entityType: "PROJECT",
      entityId: project.id,
      metadata: { name: project.name },
    });
    await publishRealtimeActivity(tx, activity);

    return project;
  });
}

export async function getOrganizationProjects(
  userId: string,
  organizationId: string,
  query: ListProjectsQuery,
) {
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership || membership.organization.isArchived) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  const where = { organizationId };
  const skip = (query.page - 1) * query.limit;
  const [projects, total] = await findProjectsPage(where, skip, query.limit);

  return {
    projects,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getProjectById(
  userId: string,
  organizationId: string,
  projectId: string
) {
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership || membership.organization.isArchived) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  const project = await findProject(organizationId, projectId);

  if (!project) {
    throw new Error("PROJECT_NOT_FOUND");
  }

  return project;
}

export async function updateProject(
  userId: string,
  organizationId: string,
  projectId: string,
  input: UpdateProjectInput
) {
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership || membership.organization.isArchived) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  if (!["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(membership.role)) {
    throw new Error("FORBIDDEN");
  }

  const project = await findProject(organizationId, projectId);

  if (!project) {
    throw new Error("PROJECT_NOT_FOUND");
  }

  return prisma.$transaction(async (tx) => {
    const updatedProject = await updateProjectRecord(tx, projectId, input);

    const activity = await createProjectActivity(tx, {
      organizationId,
      actorId: userId,
      action: "PROJECT_UPDATED",
      entityType: "PROJECT",
      entityId: projectId,
      metadata: { updatedFields: Object.keys(input) },
    });
    await publishRealtimeActivity(tx, activity);

    return updatedProject;
  });
}

export async function archiveProject(
  userId: string,
  organizationId: string,
  projectId: string
) {
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership || membership.organization.isArchived) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  if (membership.role !== "OWNER") {
    throw new Error("FORBIDDEN");
  }

  const project = await findProject(organizationId, projectId);

  if (!project) {
    throw new Error("PROJECT_NOT_FOUND");
  }

  return prisma.$transaction(async (tx) => {
    const archivedProject = await updateProjectRecord(tx, projectId, {
      status: "ARCHIVED",
    });

    const activity = await createProjectActivity(tx, {
      organizationId,
      actorId: userId,
      action: "PROJECT_ARCHIVED",
      entityType: "PROJECT",
      entityId: projectId,
      metadata: { name: project.name },
    });
    await publishRealtimeActivity(tx, activity);

    return archivedProject;
  });
}