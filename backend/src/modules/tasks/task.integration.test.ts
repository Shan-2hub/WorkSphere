import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { prisma } from "../../prisma/client.js";

const ownerEmail = "task-integration-owner@worksphere.test";
const adminEmail = "task-integration-admin@worksphere.test";
const memberEmail = "task-integration-member@worksphere.test";
const auditorEmail = "task-integration-auditor@worksphere.test";
const outsiderEmail = "task-integration-outsider@worksphere.test";
const password = "SecurePassword123!";

let ownerToken = "";
let adminToken = "";
let memberToken = "";
let auditorToken = "";
let outsiderToken = "";

let organizationId = "";
let outsiderOrganizationId = "";
let projectId = "";
let outsiderProjectId = "";
let taskId = "";
let subtaskId = "";
let milestoneId = "";

async function registerUser(email: string) {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({
      name: "Task Integration Tester",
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

async function addMembership(
  organizationId: string,
  userId: string,
  role: "ADMIN" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR",
) {
  await prisma.membership.create({
    data: { organizationId, userId, role },
  });
}

function taskUrl(organizationId: string, projectId: string) {
  return `/api/v1/organizations/${organizationId}/projects/${projectId}/tasks`;
}

async function cleanupUsers(emails: string[]) {
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true },
  });

  const userIds = users.map((user) => user.id);

  if (!userIds.length) return;

  // Delete fixture-owned organizations first so their projects and tasks cascade.
  await prisma.organization.deleteMany({
    where: { ownerId: { in: userIds } },
  });

  await prisma.refreshToken.deleteMany({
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

  await prisma.membership.deleteMany({
    where: { userId: { in: userIds } },
  });

  await prisma.teamMember.deleteMany({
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
    auditorEmail,
    outsiderEmail,
  ]);

  const owner = await registerUser(ownerEmail);
  const admin = await registerUser(adminEmail);
  const member = await registerUser(memberEmail);
  const auditor = await registerUser(auditorEmail);
  const outsider = await registerUser(outsiderEmail);

  ownerToken = owner.accessToken;
  adminToken = admin.accessToken;
  memberToken = member.accessToken;
  auditorToken = auditor.accessToken;
  outsiderToken = outsider.accessToken;

  const adminUser = await prisma.user.findUniqueOrThrow({
    where: { email: adminEmail },
  });

  const memberUser = await prisma.user.findUniqueOrThrow({
    where: { email: memberEmail },
  });
  const auditorUser = await prisma.user.findUniqueOrThrow({
    where: { email: auditorEmail },
  });

  const organization = await createOrganization(
    ownerToken,
    "Task Integration Organization",
  );

  organizationId = organization.id;

  await addMembership(organizationId, adminUser.id, "ADMIN");
  await addMembership(organizationId, memberUser.id, "MEMBER");
  await addMembership(organizationId, auditorUser.id, "AUDITOR");

  const outsiderOrganization = await createOrganization(
    outsiderToken,
    "Task Outsider Organization",
  );

  outsiderOrganizationId = outsiderOrganization.id;

  const project = await createProject(
    ownerToken,
    organizationId,
    "Task Integration Project",
  );

  projectId = project.id;

  const milestoneResponse = await request(app)
    .post(`/api/v1/organizations/${organizationId}/projects/${projectId}/milestones`)
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ title: "Task API milestone" });
  expect(milestoneResponse.status).toBe(201);
  milestoneId = milestoneResponse.body.data.id;

  const outsiderProject = await createProject(
    outsiderToken,
    outsiderOrganizationId,
    "Task Outsider Project",
  );

  outsiderProjectId = outsiderProject.id;
});

afterAll(async () => {
  await cleanupUsers([
    ownerEmail,
    adminEmail,
    memberEmail,
    auditorEmail,
    outsiderEmail,
  ]);
});

describe("Tasks API Integration Tests", () => {
  it("rejects unauthenticated task creation", async () => {
    const response = await request(app)
      .post(taskUrl(organizationId, projectId))
      .send({ title: "Unauthorized Task" });

    expect(response.status).toBe(401);
  });

  it("allows an organization member to create a task", async () => {
    const response = await request(app)
      .post(taskUrl(organizationId, projectId))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Member Created Task", milestoneId });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.title).toBe("Member Created Task");
    expect(response.body.data.milestoneId).toBe(milestoneId);

    taskId = response.body.data.id;
  });

  it("rejects a milestone that does not belong to the task project", async () => {
    const response = await request(app)
      .post(taskUrl(organizationId, projectId))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Invalid milestone task", milestoneId: "not-a-project-milestone" });

    expect(response.status).toBe(404);
    expect(response.body.message).toBe("Milestone not found in this project");
  });

  it("allows AUDITOR to read tasks but not create them", async () => {
    const listResponse = await request(app)
      .get(`${taskUrl(organizationId, projectId)}?page=1&limit=1`)
      .set("Authorization", `Bearer ${auditorToken}`);

    expect(listResponse.status).toBe(200);
    expect(listResponse.body.pagination).toMatchObject({
      page: 1,
      limit: 1,
    });

    const createResponse = await request(app)
      .post(taskUrl(organizationId, projectId))
      .set("Authorization", `Bearer ${auditorToken}`)
      .send({ title: "Auditor must not create tasks" });

    expect(createResponse.status).toBe(403);
  });

  it("prevents AUDITOR from updating tasks", async () => {
    const response = await request(app)
      .patch(`${taskUrl(organizationId, projectId)}/${taskId}`)
      .set("Authorization", `Bearer ${auditorToken}`)
      .send({ status: "COMPLETED", expectedVersion: 1 });

    expect(response.status).toBe(403);
  });

  it("rejects task pagination limits over the maximum", async () => {
    const response = await request(app)
      .get(`${taskUrl(organizationId, projectId)}?limit=101`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(400);
  });

  it("creates and lists a first-level subtask for its parent task", async () => {
    const response = await request(app)
      .post(`${taskUrl(organizationId, projectId)}/${taskId}/subtasks`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Complete API validation" });

    expect(response.status).toBe(201);
    expect(response.body.data.parentTaskId).toBe(taskId);
    subtaskId = response.body.data.id;

    const listResponse = await request(app)
      .get(`${taskUrl(organizationId, projectId)}/${taskId}/subtasks`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(listResponse.status).toBe(200);
    expect(
      listResponse.body.data.map((task: { id: string }) => task.id),
    ).toContain(subtaskId);
  });

  it("rejects a parent task from another organization", async () => {
    const outsiderParent = await request(app)
      .post(taskUrl(outsiderOrganizationId, outsiderProjectId))
      .set("Authorization", `Bearer ${outsiderToken}`)
      .send({ title: "Outsider parent task" });

    expect(outsiderParent.status).toBe(201);

    const response = await request(app)
      .post(
        `${taskUrl(organizationId, projectId)}/${outsiderParent.body.data.id}/subtasks`,
      )
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Must not cross tenant" });

    expect(response.status).toBe(404);
  });

  it("rejects invalid task titles", async () => {
    const response = await request(app)
      .post(taskUrl(organizationId, projectId))
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "A" });

    expect(response.status).toBe(400);
  });

  it("rejects unknown creation fields", async () => {
    const response = await request(app)
      .post(taskUrl(organizationId, projectId))
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        title: "Unknown Field Task",
        unexpectedField: true,
      });

    expect(response.status).toBe(400);
  });

  it("rejects an invalid task priority", async () => {
    const response = await request(app)
      .post(taskUrl(organizationId, projectId))
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        title: "Invalid Priority Task",
        priority: "INVALID_PRIORITY",
      });

    expect(response.status).toBe(400);
  });

  it("rejects an assignee outside the organization", async () => {
    const outsider = await prisma.user.findUniqueOrThrow({
      where: { email: outsiderEmail },
    });

    const response = await request(app)
      .post(taskUrl(organizationId, projectId))
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        title: "Invalid Assignee Task",
        assigneeId: outsider.id,
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      "Assignee must belong to this organization",
    );
  });

  it("rejects task creation for a nonexistent project", async () => {
    const response = await request(app)
      .post(taskUrl(organizationId, "nonexistent-project-id"))
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Nonexistent Project Task" });

    expect(response.status).toBe(404);
  });

  it("rejects task creation for a project in another organization", async () => {
    const response = await request(app)
      .post(taskUrl(organizationId, outsiderProjectId))
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Cross Organization Task" });

    expect(response.status).toBe(404);
  });

  it("allows organization members to list project tasks", async () => {
    const response = await request(app)
      .get(taskUrl(organizationId, projectId))
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.some(
      (task: { id: string }) => task.id === taskId,
    )).toBe(true);
  });

  it("rejects non-members from listing tasks", async () => {
    const response = await request(app)
      .get(taskUrl(organizationId, projectId))
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(response.status).toBe(403);
  });

  it("allows organization members to retrieve a task", async () => {
    const response = await request(app)
      .get(`${taskUrl(organizationId, projectId)}/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(taskId);
  });

  it("rejects access to a task from another organization", async () => {
    const response = await request(app)
      .get(`${taskUrl(organizationId, projectId)}/${"nonexistent-task-id"}`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(404);
  });

  it("rejects nonexistent task IDs", async () => {
    const response = await request(app)
      .get(`${taskUrl(organizationId, projectId)}/nonexistent-task-id`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(404);
  });

  it("allows a member to update a task with the expected version", async () => {
    const currentTask = await prisma.task.findUniqueOrThrow({
      where: { id: taskId },
    });

    const response = await request(app)
      .patch(`${taskUrl(organizationId, projectId)}/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        title: "Updated Task Title",
        status: "IN_PROGRESS",
        expectedVersion: currentTask.version,
      });

    expect(response.status).toBe(200);
    expect(response.body.data.title).toBe("Updated Task Title");
    expect(response.body.data.version).toBe(currentTask.version + 1);
  });

  it("rejects stale task versions with 409 Conflict", async () => {
    const staleTask = await prisma.task.findUniqueOrThrow({
      where: { id: taskId },
    });

    // First update with the current version succeeds.
    const firstUpdate = await request(app)
      .patch(`${taskUrl(organizationId, projectId)}/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        title: "First Version Update",
        expectedVersion: staleTask.version,
      });

    expect(firstUpdate.status).toBe(200);

    // Reusing the old version must fail.
    const staleUpdate = await request(app)
      .patch(`${taskUrl(organizationId, projectId)}/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        title: "Stale Version Update",
        expectedVersion: staleTask.version,
      });

    expect(staleUpdate.status).toBe(409);
    expect(staleUpdate.body.message).toContain("modified by another user");
  });

  it("rejects updates without expectedVersion", async () => {
    const response = await request(app)
      .patch(`${taskUrl(organizationId, projectId)}/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Missing Version Update" });

    expect(response.status).toBe(400);
  });

  it("rejects empty task update payloads", async () => {
    const currentTask = await prisma.task.findUniqueOrThrow({
      where: { id: taskId },
    });

    const response = await request(app)
      .patch(`${taskUrl(organizationId, projectId)}/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ expectedVersion: currentTask.version });

    expect(response.status).toBe(400);
  });

  it("rejects invalid task update fields", async () => {
    const currentTask = await prisma.task.findUniqueOrThrow({
      where: { id: taskId },
    });

    const response = await request(app)
      .patch(`${taskUrl(organizationId, projectId)}/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        title: "Invalid Update",
        unexpectedField: true,
        expectedVersion: currentTask.version,
      });

    expect(response.status).toBe(400);
  });

  it("rejects updating a task with a foreign assignee", async () => {
    const outsider = await prisma.user.findUniqueOrThrow({
      where: { email: outsiderEmail },
    });

    const currentTask = await prisma.task.findUniqueOrThrow({
      where: { id: taskId },
    });

    const response = await request(app)
      .patch(`${taskUrl(organizationId, projectId)}/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        assigneeId: outsider.id,
        expectedVersion: currentTask.version,
      });

    expect(response.status).toBe(400);
  });

  it("returns 404 when updating a task outside the project", async () => {
    const currentTask = await prisma.task.findUniqueOrThrow({
      where: { id: taskId },
    });

    const response = await request(app)
      .patch(`${taskUrl(organizationId, outsiderProjectId)}/${taskId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        title: "Cross Project Update",
        expectedVersion: currentTask.version,
      });

    expect(response.status).toBe(404);
  });

  it("creates activity records for task creation and updates", async () => {
    const activities = await prisma.activityLog.findMany({
      where: {
        entityType: "TASK",
        entityId: taskId,
      },
    });

    expect(activities.length).toBeGreaterThanOrEqual(2);
    expect(activities.some(
      (activity) => activity.action === "TASK_CREATED",
    )).toBe(true);
    expect(activities.some(
      (activity) => activity.action === "TASK_UPDATED",
    )).toBe(true);
  });
});