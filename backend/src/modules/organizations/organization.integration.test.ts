import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { prisma } from "../../prisma/client.js";

const ownerEmail = "org-integration-owner@worksphere.test";
const adminEmail = "org-integration-admin@worksphere.test";
const memberEmail = "org-integration-member@worksphere.test";
const outsiderEmail = "org-integration-outsider@worksphere.test";
const password = "SecurePassword123!";

let ownerToken = "";
let adminToken = "";
let memberToken = "";
let outsiderToken = "";

let organizationId = "";
let outsiderOrganizationId = "";

async function registerUser(email: string) {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({
      name: "Organization Integration Tester",
      email,
      password,
    });

  expect(response.status).toBe(201);
  return response.body.data;
}

async function createOrganization(token: string, name: string) {
  const response = await request(app)
    .post("/api/v1/organizations")
    .set("Authorization", `Bearer ${token}`)
    .send({ name });

  expect(response.status).toBe(201);
  return response.body.data;
}

async function addMembership(
  organizationId: string,
  userId: string,
  role: "ADMIN" | "MEMBER",
) {
  await prisma.membership.create({
    data: {
      organizationId,
      userId,
      role,
    },
  });
}

async function cleanupUsers(emails: string[]) {
    const users: { id: string }[] = await prisma.user.findMany({
        where: {
            email: { in: emails },
        },
        select: { id: true },
    });

    const userIds: string[] = users.map((user: { id: string }) => user.id);


  if (userIds.length === 0) return;

  await prisma.refreshToken.deleteMany({
    where: { userId: { in: userIds } },
  });

  await prisma.membership.deleteMany({
    where: { userId: { in: userIds } },
  });

  await prisma.teamMember.deleteMany({
    where: { userId: { in: userIds } },
  });

  await prisma.invitation.deleteMany({
    where: {
      OR: [
        { invitedById: { in: userIds } },
        { invitedUserId: { in: userIds } },
      ],
    },
  });

  await prisma.activityLog.deleteMany({
    where: { actorId: { in: userIds } },
  });

  await prisma.comment.deleteMany({
    where: { authorId: { in: userIds } },
  });

  await prisma.task.deleteMany({
    where: {
      OR: [
        { createdById: { in: userIds } },
        { assigneeId: { in: userIds } },
      ],
    },
  });

  await prisma.milestone.deleteMany({
    where: { createdById: { in: userIds } },
  });

  await prisma.project.deleteMany({
    where: { createdById: { in: userIds } },
  });

  await prisma.team.deleteMany({
    where: { createdById: { in: userIds } },
  });

  await prisma.organization.deleteMany({
    where: {
      OR: [
        { ownerId: { in: userIds } },
        { id: { in: [organizationId, outsiderOrganizationId].filter(Boolean) } },
      ],
    },
  });

  await prisma.user.deleteMany({
    where: { id: { in: userIds } },
  });
}

beforeAll(async () => {
  await cleanupUsers([
    ownerEmail,
    adminEmail,
    memberEmail,
    outsiderEmail,
  ]);

  const owner = await registerUser(ownerEmail);
  const admin = await registerUser(adminEmail);
  const member = await registerUser(memberEmail);
  const outsider = await registerUser(outsiderEmail);

  ownerToken = owner.accessToken;
  adminToken = admin.accessToken;
  memberToken = member.accessToken;
  outsiderToken = outsider.accessToken;

  const organization = await createOrganization(
    ownerToken,
    "Organization Integration Test",
  );

  organizationId = organization.id;

  await addMembership(organizationId, admin.user.id, "ADMIN");
  await addMembership(organizationId, member.user.id, "MEMBER");

  const outsiderOrganization = await createOrganization(
    outsiderToken,
    "Outsider Organization Test",
  );

  outsiderOrganizationId = outsiderOrganization.id;
});

afterAll(async () => {
  await cleanupUsers([
    ownerEmail,
    adminEmail,
    memberEmail,
    outsiderEmail,
  ]);
});

describe("Organization API Integration Tests", () => {
  it("rejects organization creation without authentication", async () => {
    const response = await request(app)
      .post("/api/v1/organizations")
      .send({ name: "Unauthorized Organization" });

    expect(response.status).toBe(401);
  });

  it("rejects invalid organization names", async () => {
    const response = await request(app)
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "A" });

    expect(response.status).toBe(400);
  });

  it("creates an organization and owner membership", async () => {
    const response = await request(app)
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Created Organization Test" });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.name).toBe("Created Organization Test");

    const activity = await prisma.activityLog.findFirst({
      where: {
        organizationId: response.body.data.id,
        action: "ORGANIZATION_CREATED",
        entityId: response.body.data.id,
      },
    });
    expect(activity?.metadata).toEqual({ name: "Created Organization Test" });

    const membership = await prisma.membership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: response.body.data.id,
          userId: (await prisma.user.findUniqueOrThrow({
            where: { email: ownerEmail },
          })).id,
        },
      },
    });

    expect(membership?.role).toBe("OWNER");
  });

  it("lists only organizations belonging to the authenticated user", async () => {
    const response = await request(app)
      .get("/api/v1/organizations")
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.some(
      (organization: { id: string }) => organization.id === organizationId,
    )).toBe(true);
    expect(response.body.data.some(
      (organization: { id: string }) => organization.id === outsiderOrganizationId,
    )).toBe(false);
  });

  it("allows an organization member to retrieve organization details", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(organizationId);
    expect(response.body.data.role).toBe("MEMBER");
  });

  it("lists members only for an organization the user belongs to", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}/members`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ email: ownerEmail, role: "OWNER" }),
        expect.objectContaining({ email: adminEmail, role: "ADMIN" }),
        expect.objectContaining({ email: memberEmail, role: "MEMBER" }),
      ]),
    );

    const outsiderResponse = await request(app)
      .get(`/api/v1/organizations/${organizationId}/members`)
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(outsiderResponse.status).toBe(404);
  });

  it("prevents non-members from accessing another organization", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(response.status).toBe(404);
  });

  it("allows the organization ADMIN to update it", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Organization Updated By Admin" });

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("Organization Updated By Admin");
  });

  it("prevents a MEMBER from updating the organization", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ name: "Unauthorized Update" });

    expect(response.status).toBe(403);
  });

  it("prevents ADMIN from granting another ADMIN role", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/invitations`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        email: "invited-admin-role@worksphere.test",
        role: "ADMIN",
      });

    expect(response.status).toBe(403);
  });

  it("allows OWNER to grant the ADMIN role", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        email: "owner-invited-admin@worksphere.test",
        role: "ADMIN",
      });

    expect(response.status).toBe(201);
    expect(response.body.data.role).toBe("ADMIN");
  });

  it("rejects invalid update payloads", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Valid Name",
        unexpectedField: "not allowed",
      });

    expect(response.status).toBe(400);
  });

  it("prevents non-members from updating another organization", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${outsiderToken}`)
      .send({ name: "Unauthorized Update" });

    expect(response.status).toBe(404);
  });

  it("prevents ADMIN from archiving the organization", async () => {
    const response = await request(app)
      .delete(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(403);
  });

  it("prevents MEMBER from archiving the organization", async () => {
    const response = await request(app)
      .delete(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(403);
  });

  it("allows OWNER to archive the organization", async () => {
    const response = await request(app)
      .delete(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.isArchived).toBe(true);
  });

  it("hides archived organizations from normal retrieval", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(404);
  });
});
