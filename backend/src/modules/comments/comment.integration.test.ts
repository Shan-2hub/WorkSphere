import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { prisma } from "../../prisma/client.js";

const ownerEmail = "comment-integration-owner@worksphere.test";
const memberEmail = "comment-integration-member@worksphere.test";
const auditorEmail = "comment-integration-auditor@worksphere.test";
const outsiderEmail = "comment-integration-outsider@worksphere.test";
const password = "SecurePassword123!";

let ownerToken = "";
let memberToken = "";
let auditorToken = "";
let outsiderToken = "";

let organizationId = "";
let outsiderOrganizationId = "";
let projectId = "";
let outsiderProjectId = "";
let taskId = "";
let commentId = "";

async function registerUser(email: string) {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({
      name: "Comment Integration Tester",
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

function taskUrl(organizationId: string, projectId: string) {
  return `/api/v1/organizations/${organizationId}/projects/${projectId}/tasks`;
}

function commentUrl(
  organizationId: string,
  projectId: string,
  taskId: string,
) {
  return `${taskUrl(organizationId, projectId)}/${taskId}/comments`;
}

async function cleanupUsers(emails: string[]) {
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true },
  });

  const userIds = users.map((user) => user.id);

  if (!userIds.length) return;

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
    memberEmail,
    auditorEmail,
    outsiderEmail,
  ]);

  const owner = await registerUser(ownerEmail);
  const member = await registerUser(memberEmail);
  const auditor = await registerUser(auditorEmail);
  const outsider = await registerUser(outsiderEmail);

  ownerToken = owner.accessToken;
  memberToken = member.accessToken;
  auditorToken = auditor.accessToken;
  outsiderToken = outsider.accessToken;

  const memberUser = await prisma.user.findUniqueOrThrow({
    where: { email: memberEmail },
  });
  const auditorUser = await prisma.user.findUniqueOrThrow({
    where: { email: auditorEmail },
  });

  const organization = await createOrganization(
    ownerToken,
    "Comment Integration Organization",
  );

  organizationId = organization.id;

  await prisma.membership.create({
    data: {
      organizationId,
      userId: memberUser.id,
      role: "MEMBER",
    },
  });
  await prisma.membership.create({
    data: {
      organizationId,
      userId: auditorUser.id,
      role: "AUDITOR",
    },
  });

  const outsiderOrganization = await createOrganization(
    outsiderToken,
    "Comment Outsider Organization",
  );

  outsiderOrganizationId = outsiderOrganization.id;

  const project = await createProject(
    ownerToken,
    organizationId,
    "Comment Integration Project",
  );

  projectId = project.id;

  const outsiderProject = await createProject(
    outsiderToken,
    outsiderOrganizationId,
    "Comment Outsider Project",
  );

  outsiderProjectId = outsiderProject.id;

  const taskResponse = await request(app)
    .post(taskUrl(organizationId, projectId))
    .set("Authorization", `Bearer ${memberToken}`)
    .send({ title: "Comment Integration Task" });

  expect(taskResponse.status).toBe(201);
  taskId = taskResponse.body.data.id;
});

afterAll(async () => {
  await cleanupUsers([
    ownerEmail,
    memberEmail,
    auditorEmail,
    outsiderEmail,
  ]);
});

describe("Comments API Integration Tests", () => {
  it("rejects unauthenticated comment creation", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, projectId, taskId))
      .send({ content: "Unauthorized comment" });

    expect(response.status).toBe(401);
  });

  it("rejects unauthenticated comment listing", async () => {
    const response = await request(app)
      .get(commentUrl(organizationId, projectId, taskId));

    expect(response.status).toBe(401);
  });

  it("allows an organization member to create a comment", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ content: "This is a valid task comment." });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.content).toBe(
      "This is a valid task comment.",
    );
    expect(response.body.data.taskId).toBe(taskId);
    expect(response.body.data.author).toBeDefined();

    commentId = response.body.data.id;
  });

  it("allows AUDITOR to read comments but not create them", async () => {
    const listResponse = await request(app)
      .get(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${auditorToken}`);

    expect(listResponse.status).toBe(200);

    const createResponse = await request(app)
      .post(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${auditorToken}`)
      .send({ content: "Auditors cannot write comments." });

    expect(createResponse.status).toBe(403);
  });

  it("trims comment content", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ content: "   Trimmed comment   " });

    expect(response.status).toBe(201);
    expect(response.body.data.content).toBe("Trimmed comment");
  });

  it("rejects empty comment content", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ content: "" });

    expect(response.status).toBe(400);
  });

  it("rejects whitespace-only comment content", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ content: "     " });

    expect(response.status).toBe(400);
  });

  it("rejects comment content exceeding 2000 characters", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ content: "a".repeat(2001) });

    expect(response.status).toBe(400);
  });

  it("rejects unknown comment fields", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        content: "Valid comment",
        unexpectedField: true,
      });

    expect(response.status).toBe(400);
  });

  it("rejects non-members from creating comments", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${outsiderToken}`)
      .send({ content: "Unauthorized organization comment" });

    expect(response.status).toBe(403);
  });

  it("rejects non-members from listing comments", async () => {
    const response = await request(app)
      .get(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(response.status).toBe(403);
  });

  it("allows organization members to list task comments", async () => {
    const response = await request(app)
      .get(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.some(
      (comment: { id: string }) => comment.id === commentId,
    )).toBe(true);
  });

  it("returns comments in ascending creation order", async () => {
    const response = await request(app)
      .get(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);

    const comments = response.body.data;
    const timestamps = comments.map(
      (comment: { createdAt: string }) =>
        new Date(comment.createdAt).getTime(),
    );

    expect(timestamps).toEqual([...timestamps].sort((a, b) => a - b));
  });

  it("includes author information when listing comments", async () => {
    const response = await request(app)
      .get(commentUrl(organizationId, projectId, taskId))
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);

    const comment = response.body.data.find(
      (item: { id: string }) => item.id === commentId,
    );

    expect(comment).toBeDefined();
    expect(comment.author).toBeDefined();
    expect(comment.author.id).toBeTruthy();
    expect(comment.author.name).toBeTruthy();
    expect(comment.author.email).toBe(memberEmail);
  });

  it("returns 404 when creating a comment for a nonexistent task", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, projectId, "nonexistent-task-id"))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ content: "Comment on nonexistent task" });

    expect(response.status).toBe(404);
  });

  it("returns 404 when listing comments for a nonexistent task", async () => {
    const response = await request(app)
      .get(commentUrl(organizationId, projectId, "nonexistent-task-id"))
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(404);
  });

  it("rejects comments when the task belongs to another project", async () => {
    const response = await request(app)
      .post(commentUrl(organizationId, outsiderProjectId, taskId))
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ content: "Cross-project comment" });

    expect(response.status).toBe(404);
  });

  it("rejects listing comments when the task belongs to another project", async () => {
    const response = await request(app)
      .get(commentUrl(organizationId, outsiderProjectId, taskId))
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(404);
  });

  it("creates a COMMENT_CREATED activity log entry", async () => {
    const activity = await prisma.activityLog.findFirst({
      where: {
        entityType: "COMMENT",
        entityId: commentId,
        action: "COMMENT_CREATED",
      },
    });

    expect(activity).not.toBeNull();
    expect(activity?.organizationId).toBe(organizationId);
    expect(activity?.actorId).toBeTruthy();
    expect(activity?.metadata).toMatchObject({
      taskId,
      projectId,
    });
  });
});