import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { pool, prisma } from "../../prisma/client.js";

const ownerEmail = "project-integration-owner@worksphere.test";
const adminEmail = "project-integration-admin@worksphere.test";
const memberEmail = "project-integration-member@worksphere.test";
const projectManagerEmail = "project-integration-manager@worksphere.test";
const auditorEmail = "project-integration-auditor@worksphere.test";
const outsiderEmail = "project-integration-outsider@worksphere.test";
const password = "SecurePassword123!";

let ownerToken = "";
let adminToken = "";
let memberToken = "";
let projectManagerToken = "";
let auditorToken = "";
let outsiderToken = "";

let organizationId = "";
let outsiderOrganizationId = "";
let projectId = "";
let outsiderProjectId = "";

async function registerUser(email: string) {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({
      name: "Project Integration Tester",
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
  role: "ADMIN" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR",
) {
  await prisma.membership.create({
    data: { organizationId, userId, role },
  });
}

async function createProject(
  token: string,
  organizationId: string,
  name: string,
) {
  const response = await request(app)
    .post(`/api/v1/organizations/${organizationId}/projects`)
    .set("Authorization", `Bearer ${token}`)
    .send({ name });

  expect(response.status).toBe(201);
  return response.body.data;
}

async function cleanupUsers(emails: string[]) {
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true },
  });

  const userIds: string[] = users.map((user: { id: string }) => user.id);

  if (userIds.length === 0) return;

  await prisma.refreshToken.deleteMany({
    where: { userId: { in: userIds } },
  });

  await prisma.comment.deleteMany({
    where: { authorId: { in: userIds } },
  });

  await prisma.activityLog.deleteMany({
    where: { actorId: { in: userIds } },
  });

  await prisma.invitation.deleteMany({
    where: {
      OR: [
        { invitedById: { in: userIds } },
        { invitedUserId: { in: userIds } },
      ],
    },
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

  await prisma.teamMember.deleteMany({
    where: { userId: { in: userIds } },
  });

  await prisma.project.deleteMany({
    where: {
      OR: [
        { createdById: { in: userIds } },
        { id: { in: [projectId, outsiderProjectId].filter(Boolean) } },
      ],
    },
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

  await prisma.membership.deleteMany({
    where: { userId: { in: userIds } },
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
    projectManagerEmail,
    auditorEmail,
    outsiderEmail,
  ]);

  const owner = await registerUser(ownerEmail);
  const admin = await registerUser(adminEmail);
  const member = await registerUser(memberEmail);
  const projectManager = await registerUser(projectManagerEmail);
  const auditor = await registerUser(auditorEmail);
  const outsider = await registerUser(outsiderEmail);

  ownerToken = owner.accessToken;
  adminToken = admin.accessToken;
  memberToken = member.accessToken;
  projectManagerToken = projectManager.accessToken;
  auditorToken = auditor.accessToken;
  outsiderToken = outsider.accessToken;

  const ownerUser = await prisma.user.findUniqueOrThrow({
    where: { email: ownerEmail },
  });

  const adminUser = await prisma.user.findUniqueOrThrow({
    where: { email: adminEmail },
  });

  const memberUser = await prisma.user.findUniqueOrThrow({
    where: { email: memberEmail },
  });
  const projectManagerUser = await prisma.user.findUniqueOrThrow({
    where: { email: projectManagerEmail },
  });
  const auditorUser = await prisma.user.findUniqueOrThrow({
    where: { email: auditorEmail },
  });

  const outsiderUser = await prisma.user.findUniqueOrThrow({
    where: { email: outsiderEmail },
  });

  const organization = await createOrganization(
    ownerToken,
    "Project Integration Organization",
  );

  organizationId = organization.id;

  await addMembership(organizationId, adminUser.id, "ADMIN");
  await addMembership(organizationId, memberUser.id, "MEMBER");
  await addMembership(organizationId, projectManagerUser.id, "PROJECT_MANAGER");
  await addMembership(organizationId, auditorUser.id, "AUDITOR");

  const outsiderOrganization = await createOrganization(
    outsiderToken,
    "Project Outsider Organization",
  );

  outsiderOrganizationId = outsiderOrganization.id;

  const project = await createProject(
    ownerToken,
    organizationId,
    "Integration Test Project",
  );

  projectId = project.id;

  const outsiderProject = await createProject(
    outsiderToken,
    outsiderOrganizationId,
    "Outsider Project",
  );

  outsiderProjectId = outsiderProject.id;
});

afterAll(async () => {
  await cleanupUsers([
    ownerEmail,
    adminEmail,
    memberEmail,
    projectManagerEmail,
    auditorEmail,
    outsiderEmail,
  ]);
});

describe("Projects API Integration Tests", () => {
  it("returns projects with bounded pagination metadata", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}/projects?page=1&limit=1`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 1,
    });
    expect(response.body.pagination.total).toBeGreaterThanOrEqual(1);
  });

  it("rejects invalid project pagination parameters", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}/projects?page=0`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(400);
  });

  it("rejects unauthenticated project creation", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .send({ name: "Unauthorized Project" });

    expect(response.status).toBe(401);
  });

  it("allows OWNER to create a project", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Owner Created Project" });

    expect(response.status).toBe(201);
    expect(response.body.data.name).toBe("Owner Created Project");

    const activity = await prisma.activityLog.findFirst({
      where: {
        organizationId,
        action: "PROJECT_CREATED",
        entityId: response.body.data.id,
      },
    });

    expect(activity?.metadata).toEqual({ name: "Owner Created Project" });
  });

  it("publishes project activity after the transaction commits", async () => {
    const listener = await pool.connect();
    try {
      await listener.query("LISTEN worksphere_activity");
      const eventPromise = new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Timed out waiting for project notification")),
          5_000,
        );
        listener.once("notification", (notification) => {
          clearTimeout(timeout);
          if (notification.payload) {
            resolve(notification.payload);
          } else {
            reject(new Error("Project notification had no payload"));
          }
        });
      });

      const response = await request(app)
        .post(`/api/v1/organizations/${organizationId}/projects`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Realtime Project" });

      expect(response.status).toBe(201);
      expect(JSON.parse(await eventPromise)).toMatchObject({
        organizationId,
        action: "PROJECT_CREATED",
        entityType: "PROJECT",
        entityId: response.body.data.id,
      });
    } finally {
      await listener.query("UNLISTEN worksphere_activity");
      listener.release();
    }
  });

  it("allows ADMIN to create a project", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Admin Created Project" });

    expect(response.status).toBe(201);
  });

  it("prevents MEMBER from creating projects", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ name: "Member Unauthorized Project" });

    expect(response.status).toBe(403);
  });

  it("allows PROJECT_MANAGER to create projects", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${projectManagerToken}`)
      .send({ name: "Manager Created Project" });

    expect(response.status).toBe(201);
  });

  it("keeps AUDITOR read-only for project creation", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${auditorToken}`)
      .send({ name: "Auditor Unauthorized Project" });

    expect(response.status).toBe(403);
  });

  it("rejects invalid project names", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "A" });

    expect(response.status).toBe(400);
  });

  it("rejects invalid project colors", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Invalid Color Project",
        color: "red",
      });

    expect(response.status).toBe(400);
  });

  it("rejects due dates before start dates", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Invalid Date Project",
        startDate: "2026-12-20",
        dueDate: "2026-12-10",
      });

    expect(response.status).toBe(400);
  });

  it("rejects unknown creation fields", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Unknown Field Project",
        unexpectedField: true,
      });

    expect(response.status).toBe(400);
  });

  it("lists projects for organization members", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.some(
      (project: { id: string }) => project.id === projectId,
    )).toBe(true);
  });

  it("prevents non-members from listing organization projects", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(response.status).toBe(404);
  });

  it("allows members to retrieve a project", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(projectId);
  });

  it("prevents cross-organization project retrieval", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}/projects/${outsiderProjectId}`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(404);
  });

  it("returns 404 for nonexistent project", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}/projects/nonexistent-project-id`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(404);
  });

  it("allows ADMIN to update a project", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Admin Updated Project",
        description: "Updated through integration test",
        color: "#336699",
        status: "ACTIVE",
      });

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("Admin Updated Project");
    expect(response.body.data.status).toBe("ACTIVE");
  });

  it("prevents MEMBER from updating projects", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ name: "Member Unauthorized Update" });

    expect(response.status).toBe(403);
  });

  it("rejects empty project update payloads", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({});

    expect(response.status).toBe(400);
  });

  it("rejects invalid project status", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ status: "INVALID_STATUS" });

    expect(response.status).toBe(400);
  });

  it("allows OWNER to archive a project", async () => {
    const response = await request(app)
      .delete(`/api/v1/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("ARCHIVED");
  });

  it("prevents ADMIN from archiving projects", async () => {
    const response = await request(app)
      .delete(`/api/v1/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(403);
  });

  it("prevents MEMBER from archiving projects", async () => {
    const response = await request(app)
      .delete(`/api/v1/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(403);
  });
});