import { randomBytes, createHash } from "node:crypto";
import { prisma } from "../../prisma/client.js";
import { sendInvitationEmail } from "../../integrations/email.service.js";
import {
  createInvitation as persistInvitation,
  createInvitationActivity,
  createInvitationMembership,
  findAcceptingUser,
  findInvitationById,
  findInvitationByToken,
  findInvitationOrganization,
  findInvitationPage,
  findMembershipForUser,
  findMembershipForUserInTransaction,
  findOrganization,
  findOrganizationMembership,
  findPendingInvitation,
  findUserByEmail,
  updateInvitation,
} from "./invitation.repository.js";
import type {
  CreateInvitationInput,
  ListInvitationsQuery,
} from "./invitation.validation.js";

const INVITATION_EXPIRY_DAYS = 7;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function sanitizeInvitation<T extends { tokenHash: string }>(invitation: T) {
  const { tokenHash, ...safeInvitation } = invitation;
  return safeInvitation;
}

async function verifyOrganizationAdmin(
  organizationId: string,
  userId: string,
) {
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership) {
    throw new Error("FORBIDDEN");
  }

  if (!["OWNER", "ADMIN"].includes(membership.role)) {
    throw new Error("ADMIN_REQUIRED");
  }

  const organization = await findOrganization(organizationId);

  if (!organization) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  if (organization.isArchived) {
    throw new Error("ORGANIZATION_ARCHIVED");
  }

  return membership;
}

export async function createInvitation(
  organizationId: string,
  userId: string,
  input: CreateInvitationInput,
) {
  const membership = await verifyOrganizationAdmin(organizationId, userId);

  if (input.role === "ADMIN" && membership.role !== "OWNER") {
    throw new Error("OWNER_REQUIRED");
  }

  const email = input.email.toLowerCase().trim();

  const existingUser = await findUserByEmail(email);

  if (existingUser) {
    const existingMembership = await findMembershipForUser(
      organizationId,
      existingUser.id,
    );

    if (existingMembership) {
      throw new Error("USER_ALREADY_MEMBER");
    }
  }

  const pendingInvitation = await findPendingInvitation(organizationId, email);

  if (pendingInvitation) {
    if (pendingInvitation.expiresAt > new Date()) {
      throw new Error("INVITATION_ALREADY_PENDING");
    }

    await updateInvitation(prisma, pendingInvitation.id, { status: "EXPIRED" });
  }

  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + INVITATION_EXPIRY_DAYS);

  const invitation = await prisma.$transaction(async (tx) => {
    const created = await persistInvitation(tx, {
      organizationId,
      invitedEmail: email,
      invitedUserId: existingUser?.id ?? null,
      role: input.role,
      tokenHash,
      invitedById: userId,
      expiresAt,
    });

    await createInvitationActivity(tx, {
      organizationId,
      actorId: userId,
      action: "INVITATION_CREATED",
      entityType: "INVITATION",
      entityId: created.id,
      metadata: {
        email,
        role: input.role,
      },
    });

    return created;
  });

  let emailDelivery: "disabled" | "sent" | "failed";
  try {
    emailDelivery = await sendInvitationEmail({
      email,
      organizationId,
      role: input.role,
      token: rawToken,
    });
  } catch (error) {
    emailDelivery = "failed";
    console.error("Invitation email delivery failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
  }

  return {
    ...sanitizeInvitation(invitation),
    token: rawToken,
    emailDelivery,
  };
}

export async function listInvitations(
  organizationId: string,
  userId: string,
  query: ListInvitationsQuery,
) {
  await verifyOrganizationAdmin(organizationId, userId);

  const where = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [invitations, total] = await findInvitationPage(
    where,
    skip,
    query.limit,
  );

  return {
    invitations: invitations.map((invitation) =>
      sanitizeInvitation(invitation),
    ),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function revokeInvitation(
  organizationId: string,
  userId: string,
  invitationId: string,
) {
  await verifyOrganizationAdmin(organizationId, userId);

  const invitation = await findInvitationById(organizationId, invitationId);

  if (!invitation) {
    throw new Error("INVITATION_NOT_FOUND");
  }

  if (invitation.status !== "PENDING") {
    throw new Error("INVITATION_NOT_PENDING");
  }

  if (invitation.expiresAt <= new Date()) {
    await updateInvitation(prisma, invitation.id, { status: "EXPIRED" });

    throw new Error("INVITATION_EXPIRED");
  }

  return prisma.$transaction(async (tx) => {
    const revoked = await updateInvitation(tx, invitation.id, {
      status: "REVOKED",
    });

    await createInvitationActivity(tx, {
      organizationId,
      actorId: userId,
      action: "INVITATION_REVOKED",
      entityType: "INVITATION",
      entityId: invitation.id,
    });

    return sanitizeInvitation(revoked);
  });
}

export async function acceptInvitation(
  userId: string,
  token: string,
) {
  const tokenHash = hashToken(token);

  const existingInvitation = await findInvitationByToken(prisma, tokenHash);

  if (!existingInvitation) {
    throw new Error("INVITATION_NOT_FOUND");
  }

  if (
    existingInvitation.status === "PENDING" &&
    existingInvitation.expiresAt <= new Date()
  ) {
    await updateInvitation(prisma, existingInvitation.id, {
      status: "EXPIRED",
    });

    throw new Error("INVITATION_EXPIRED");
  }

  return prisma.$transaction(async (tx) => {
    const invitation = await findInvitationByToken(tx, tokenHash);

    if (!invitation) {
      throw new Error("INVITATION_NOT_FOUND");
    }

    if (invitation.status !== "PENDING") {
      throw new Error("INVITATION_NOT_PENDING");
    }

    if (invitation.expiresAt <= new Date()) {
      throw new Error("INVITATION_EXPIRED");
    }

    const user = await findAcceptingUser(tx, userId);

    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    if (
      user.email.trim().toLowerCase() !==
      invitation.invitedEmail.trim().toLowerCase()
    ) {
      throw new Error("INVITATION_EMAIL_MISMATCH");
    }

    const existingMembership = await findMembershipForUserInTransaction(
      tx,
      invitation.organizationId,
      userId,
    );

    if (existingMembership) {
      throw new Error("USER_ALREADY_MEMBER");
    }

    const organization = await findInvitationOrganization(
      tx,
      invitation.organizationId,
    );

    if (!organization || organization.isArchived) {
      throw new Error("ORGANIZATION_UNAVAILABLE");
    }

    await createInvitationMembership(tx, {
      organizationId: invitation.organizationId,
      userId,
      role: invitation.role,
    });

    const accepted = await updateInvitation(tx, invitation.id, {
      status: "ACCEPTED",
      acceptedAt: new Date(),
      invitedUserId: userId,
    });

    await createInvitationActivity(tx, {
      organizationId: invitation.organizationId,
      actorId: userId,
      action: "INVITATION_ACCEPTED",
      entityType: "INVITATION",
      entityId: invitation.id,
    });

    return sanitizeInvitation(accepted);
  });
}