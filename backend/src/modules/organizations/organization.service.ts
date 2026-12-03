import { prisma } from "../../prisma/client.js";
import {
  createMembership,
  createOrganization as persistOrganization,
  createOrganizationActivity,
  findOrganizationMembers,
  findMembershipWithOrganization,
  findUserMemberships,
  updateOrganization as persistOrganizationUpdate,
} from "./organization.repository.js";
import type { CreateOrganizationInput } from "./organization.validation.js";
import { randomBytes } from "crypto";
import type { UpdateOrganizationInput } from "./organization.validation.js";


function generateSlug(name: string): string {
  const baseSlug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const suffix = randomBytes(3).toString("hex");

  return `${baseSlug}-${suffix}`;
}

export async function createOrganization(
  userId: string,
  input: CreateOrganizationInput
) {
  const slug = generateSlug(input.name);

  return prisma.$transaction(async (tx) => {
    const organization = await persistOrganization(tx, {
      name: input.name,
      slug,
      ownerId: userId,
    });

    await createMembership(tx, {
      organizationId: organization.id,
      userId,
      role: "OWNER",
    });

    await createOrganizationActivity(tx, {
      organizationId: organization.id,
      actorId: userId,
      action: "ORGANIZATION_CREATED",
      entityType: "ORGANIZATION",
      entityId: organization.id,
      metadata: { name: organization.name },
    });

    return organization;
  });
}

export async function getUserOrganizations(userId: string) {
  const memberships = await findUserMemberships(userId);

  return memberships.map((membership) => ({
    id: membership.organization.id,
    name: membership.organization.name,
    slug: membership.organization.slug,
    role: membership.role,
    joinedAt: membership.joinedAt,
    createdAt: membership.organization.createdAt,
  }));
}

export async function getOrganizationById(
  userId: string,
  organizationId: string
) {
  const membership = await findMembershipWithOrganization(
    organizationId,
    userId,
  );

  if (!membership || membership.organization.isArchived) {
    return null;
  }

  return {
    id: membership.organization.id,
    name: membership.organization.name,
    slug: membership.organization.slug,
    role: membership.role,
    ownerId: membership.organization.ownerId,
    isArchived: membership.organization.isArchived,
    createdAt: membership.organization.createdAt,
    updatedAt: membership.organization.updatedAt,
  };
}

export async function getOrganizationMembers(
  userId: string,
  organizationId: string,
) {
  const membership = await findMembershipWithOrganization(
    organizationId,
    userId,
  );

  if (!membership || membership.organization.isArchived) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  const members = await findOrganizationMembers(organizationId);
  return members.map((member) => ({
    id: member.user.id,
    name: member.user.name,
    email: member.user.email,
    role: member.role,
    joinedAt: member.joinedAt,
  }));
}

export async function updateOrganization(
  userId: string,
  organizationId: string,
  input: UpdateOrganizationInput
) {
  const membership = await findMembershipWithOrganization(
    organizationId,
    userId,
  );

  if (!membership || membership.organization.isArchived) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  if (!["OWNER", "ADMIN"].includes(membership.role)) {
    throw new Error("FORBIDDEN");
  }

  return prisma.$transaction(async (tx) => {
    const updatedOrganization = await persistOrganizationUpdate(
      tx,
      organizationId,
      { name: input.name },
    );

    await createOrganizationActivity(tx, {
      organizationId,
      actorId: userId,
      action: "ORGANIZATION_UPDATED",
      entityType: "ORGANIZATION",
      entityId: organizationId,
      metadata: { name: input.name },
    });

    return updatedOrganization;
  });
}

export async function archiveOrganization(
  userId: string,
  organizationId: string
) {
  const membership = await findMembershipWithOrganization(
    organizationId,
    userId,
  );

  if (!membership || membership.organization.isArchived) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  if (membership.role !== "OWNER") {
    throw new Error("FORBIDDEN");
  }

  return prisma.$transaction(async (tx) => {
    const archivedOrganization = await persistOrganizationUpdate(
      tx,
      organizationId,
      { isArchived: true },
    );

    await createOrganizationActivity(tx, {
      organizationId,
      actorId: userId,
      action: "ORGANIZATION_ARCHIVED",
      entityType: "ORGANIZATION",
      entityId: organizationId,
      metadata: { name: membership.organization.name },
    });

    return archivedOrganization;
  });
}