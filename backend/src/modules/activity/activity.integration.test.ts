import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { prisma } from "../../prisma/client.js";

const ownerEmail = "activity-integration-owner@worksphere.test";
const memberEmail = "activity-integration-member@worksphere.test";
const outsiderEmail = "activity-integration-outsider@worksphere.test";
const password = "SecurePassword123!";

let ownerToken = "";
let memberToken = "";
let outsiderToken = "";

let organizationId = "";
let outsiderOrganizationId = "";

async function registerUser(email: string) {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({
      name: "Activity Integration Tester",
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

function activityUrl(organizationId: string) {
  return `/api/v1/organizations/${organizationId}/activity`;
}

async function seedActivity(
  organizationId: string,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
  createdAt: Date,
) {
  return prisma.activityLog.create({
    data: {
      organizationId,
      actorId,
      action,
      entityType,
      entityId,
      metadata: { testFixture: true },
      createdAt,
    },
  });
}

beforeAll(async () => {
  await cleanupUsers([
    ownerEmail,
    memberEmail,
    outsiderEmail,
  ]);

  const owner = await registerUser(ownerEmail);
  const member = await registerUser(memberEmail);
  const outsider = await registerUser(outsiderEmail);

  ownerToken = owner.accessToken;
  memberToken = member.accessToken;
  outsiderToken = outsider.accessToken;

  const memberUser = await prisma.user.findUniqueOrThrow({
    where: { email: memberEmail },
  });

  const ownerOrganization = await createOrganization(
    ownerToken,
    "Activity Integration Organization",
  );

  organizationId = ownerOrganization.id;

  await prisma.membership.create({
    data: {
      organizationId,
      userId: memberUser.id,
      role: "MEMBER",
    },
  });

  const outsiderOrganization = await createOrganization(
    outsiderToken,
    "Activity Outsider Organization",
  );

  outsiderOrganizationId = outsiderOrganization.id;

  const ownerUser = await prisma.user.findUniqueOrThrow({
    where: { email: ownerEmail },
  });

  const baseTime = Date.now();

  // Seed controlled activity records to verify filtering and pagination.
  await seedActivity(
    organizationId,
    ownerUser.id,
    "TASK_CREATED",
    "TASK",
    "activity-task-1",
    new Date(baseTime - 5000),
  );

  await seedActivity(
    organizationId,
    memberUser.id,
    "TASK_UPDATED",
    "TASK",
    "activity-task-2",
    new Date(baseTime - 4000),
  );

  await seedActivity(
    organizationId,
    ownerUser.id,
    "COMMENT_CREATED",
    "COMMENT",
    "activity-comment-1",
    new Date(baseTime - 3000),
  );

  await seedActivity(
    organizationId,
    memberUser.id,
    "TASK_CREATED",
    "TASK",
    "activity-task-3",
    new Date(baseTime - 2000),
  );

  await seedActivity(
    organizationId,
    ownerUser.id,
    "PROJECT_CREATED",
    "PROJECT",
    "activity-project-1",
    new Date(baseTime - 1000),
  );

  const outsiderUser = await prisma.user.findUniqueOrThrow({
    where: { email: outsiderEmail },
  });

  await seedActivity(
    outsiderOrganizationId,
    outsiderUser.id,
    "OUTSIDER_ACTIVITY",
    "TEST",
    "outsider-activity-1",
    new Date(baseTime),
  );
});

afterAll(async () => {
  await cleanupUsers([
    ownerEmail,
    memberEmail,
    outsiderEmail,
  ]);
});

describe("Activity API Integration Tests", () => {
  it("rejects unauthenticated activity requests", async () => {
    const response = await request(app)
      .get(activityUrl(organizationId));

    expect(response.status).toBe(401);
  });

  it("rejects unauthenticated realtime activity requests", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}/events`);

    expect(response.status).toBe(401);
  });

  it("rejects realtime activity requests from outside the organization", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}/events`)
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(response.status).toBe(403);
  });

  it("streams a ready event to an organization member", async () => {
    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => {
      server.once("listening", resolve);
    });

    const address = server.address();
    if (!address || typeof address === "string") {
      server.close();
      throw new Error("Could not start the activity stream test server");
    }

    const controller = new AbortController();
    const streamTimeout = setTimeout(() => controller.abort(), 4_000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const response = await fetch(
        `http://127.0.0.1:${address.port}${activityUrl(organizationId)}/events`,
        {
          headers: { Authorization: `Bearer ${ownerToken}` },
          signal: controller.signal,
        },
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/event-stream");

      reader = response.body?.getReader();
      if (!reader) throw new Error("Activity response had no readable stream");
      const decoder = new TextDecoder();
      let output = "";
      while (!output.includes("event: ready")) {
        const { done, value } = await reader.read();
        if (done) break;
        output += decoder.decode(value, { stream: true });
      }

      expect(output).toContain(`"organizationId":"${organizationId}"`);

      const projectResponse = await request(app)
        .post(`/api/v1/organizations/${organizationId}/projects`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Realtime Stream Project" });
      expect(projectResponse.status).toBe(201);

      while (!output.includes("event: workspace.activity")) {
        const { done, value } = await reader.read();
        if (done) break;
        output += decoder.decode(value, { stream: true });
      }

      expect(output).toContain("event: workspace.activity");
      expect(output).toContain(`"entityId":"${projectResponse.body.data.id}"`);
    } finally {
      clearTimeout(streamTimeout);
      if (reader) await reader.cancel();
      controller.abort();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }
  });

  it("allows an organization member to retrieve activity", async () => {
    const response = await request(app)
      .get(activityUrl(organizationId))
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThan(0);
  });

  it("allows the organization owner to retrieve activity", async () => {
    const response = await request(app)
      .get(activityUrl(organizationId))
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it("rejects users outside the organization", async () => {
    const response = await request(app)
      .get(activityUrl(organizationId))
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(response.status).toBe(403);
  });

  it("returns pagination metadata with default values", async () => {
    const response = await request(app)
      .get(activityUrl(organizationId))
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 20,
    });
    expect(response.body.pagination.total).toBeGreaterThanOrEqual(5);
    expect(response.body.pagination.totalPages).toBeGreaterThanOrEqual(1);
  });

  it("supports custom page and limit values", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?page=1&limit=2`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.pagination.page).toBe(1);
    expect(response.body.pagination.limit).toBe(2);
    expect(response.body.data.length).toBeLessThanOrEqual(2);
  });

  it("returns activities in descending creation order", async () => {
    const response = await request(app)
      .get(activityUrl(organizationId))
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);

    const timestamps = response.body.data.map(
      (activity: { createdAt: string }) =>
        new Date(activity.createdAt).getTime(),
    );

    expect(timestamps).toEqual(
      [...timestamps].sort((a, b) => b - a),
    );
  });

  it("filters activity by action", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?action=TASK_CREATED`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThanOrEqual(2);

    expect(response.body.data.every(
      (activity: { action: string }) =>
        activity.action === "TASK_CREATED",
    )).toBe(true);
  });

  it("filters activity by entityType", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?entityType=COMMENT`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThanOrEqual(1);

    expect(response.body.data.every(
      (activity: { entityType: string }) =>
        activity.entityType === "COMMENT",
    )).toBe(true);
  });

  it("supports combined action and entityType filters", async () => {
    const response = await request(app)
      .get(
        `${activityUrl(organizationId)}?action=TASK_CREATED&entityType=TASK`,
      )
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThanOrEqual(2);

    expect(response.body.data.every(
      (activity: { action: string; entityType: string }) =>
        activity.action === "TASK_CREATED" &&
        activity.entityType === "TASK",
    )).toBe(true);
  });

  it("returns correct pagination totals when filtering", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?action=TASK_CREATED&limit=1`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.pagination.limit).toBe(1);
    expect(response.body.pagination.total).toBeGreaterThanOrEqual(2);
    expect(response.body.pagination.totalPages).toBe(
      response.body.pagination.total,
    );
    expect(response.body.data.length).toBe(1);
  });

  it("returns the second page of activity records", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?page=2&limit=2`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.pagination.page).toBe(2);
    expect(response.body.pagination.limit).toBe(2);
    expect(response.body.data.length).toBeLessThanOrEqual(2);
  });

  it("includes actor information in activity records", async () => {
    const response = await request(app)
      .get(activityUrl(organizationId))
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);

    const activity = response.body.data[0];

    expect(activity.actor).toBeDefined();
    expect(activity.actor.id).toBeTruthy();
    expect(activity.actor.name).toBeTruthy();
    expect(activity.actor.email).toBeTruthy();
  });

  it("rejects page values less than one", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?page=0`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(400);
  });

  it("rejects negative page values", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?page=-1`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(400);
  });

  it("rejects zero limit", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?limit=0`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(400);
  });

  it("rejects limits greater than 100", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?limit=101`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(400);
  });

  it("rejects non-integer pagination values", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?page=1.5&limit=2.5`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(400);
  });

  it("returns an empty page when requested page exceeds available data", async () => {
    const response = await request(app)
      .get(`${activityUrl(organizationId)}?page=999&limit=2`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination.page).toBe(999);
  });

  it("does not expose another organization's activity", async () => {
    const response = await request(app)
      .get(activityUrl(organizationId))
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(response.status).toBe(403);

    const outsiderResponse = await request(app)
      .get(activityUrl(outsiderOrganizationId))
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(outsiderResponse.status).toBe(200);
    expect(outsiderResponse.body.data.some(
      (activity: { action: string }) =>
        activity.action === "OUTSIDER_ACTIVITY",
    )).toBe(true);
  });
});