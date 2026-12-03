import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const storage = vi.hoisted(() => ({
  putAttachmentObject: vi.fn(),
  getAttachmentObject: vi.fn(),
  deleteAttachmentObject: vi.fn(),
}));

vi.mock("./attachment.storage.js", () => storage);

import app from "../../app.js";
import { prisma } from "../../prisma/client.js";

const ownerEmail = "attachment-owner@worksphere.test";
const outsiderEmail = "attachment-outsider@worksphere.test";
const password = "SecurePassword123!";
let ownerToken = "";
let outsiderToken = "";
let organizationId = "";
let projectId = "";
let taskId = "";

async function register(email: string) {
  const response = await request(app).post("/api/v1/auth/register").send({
    name: "Attachment Integration Tester",
    email,
    password,
  });
  expect(response.status).toBe(201);
  return response.body.data;
}

async function cleanup() {
  const users = await prisma.user.findMany({
    where: { email: { in: [ownerEmail, outsiderEmail] } },
    select: { id: true },
  });
  const userIds = users.map(({ id }) => id);
  if (!userIds.length) return;
  await prisma.organization.deleteMany({ where: { ownerId: { in: userIds } } });
  await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.membership.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

function taskUrl(orgId = organizationId, prjId = projectId) {
  return `/api/v1/organizations/${orgId}/projects/${prjId}/tasks/${taskId}/attachments`;
}

beforeEach(() => {
  storage.putAttachmentObject.mockResolvedValue(undefined);
  storage.getAttachmentObject.mockResolvedValue(Buffer.from("hello attachment"));
  storage.deleteAttachmentObject.mockResolvedValue(undefined);
});

beforeAll(async () => {
  await cleanup();
  const owner = await register(ownerEmail);
  const outsider = await register(outsiderEmail);
  ownerToken = owner.accessToken;
  outsiderToken = outsider.accessToken;

  const organizationResponse = await request(app)
    .post("/api/v1/organizations")
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ name: "Attachment Integration Organization" });
  expect(organizationResponse.status).toBe(201);
  organizationId = organizationResponse.body.data.id;

  const ownerUser = await prisma.user.findUniqueOrThrow({
    where: { email: ownerEmail },
    select: { id: true },
  });
  const project = await prisma.project.create({
    data: {
      organizationId,
      name: "Attachment Integration Project",
      createdById: ownerUser.id,
    },
  });
  projectId = project.id;
  const task = await prisma.task.create({
    data: {
      organizationId,
      projectId,
      title: "Attachment test task",
      createdById: ownerUser.id,
    },
  });
  taskId = task.id;
});

afterAll(async () => {
  await cleanup();
});

describe("Task attachment object storage", () => {
  it("stores, lists, and downloads a tenant-scoped attachment", async () => {
    const upload = await request(app)
      .post(taskUrl())
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Content-Type", "text/plain")
      .set("x-file-name", "notes.txt")
      .send(Buffer.from("hello attachment"));

    expect(upload.status).toBe(201);
    expect(upload.body.data).toMatchObject({
      organizationId,
      taskId,
      fileName: "notes.txt",
      mimeType: "text/plain",
      sizeBytes: 16,
    });
    expect(storage.putAttachmentObject).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`^${organizationId}/${taskId}/`)),
      expect.any(Buffer),
      "text/plain",
    );

    const listed = await request(app)
      .get(taskUrl())
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0].id).toBe(upload.body.data.id);
    expect(listed.body.data[0]).not.toHaveProperty("storageKey");

    const downloaded = await request(app)
      .get(`${taskUrl()}/${upload.body.data.id}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(downloaded.status).toBe(200);
    expect(downloaded.text).toBe("hello attachment");
    expect(downloaded.headers["content-disposition"]).toContain("notes.txt");
  });

  it("rejects cross-tenant access before touching object storage", async () => {
    const response = await request(app)
      .post(taskUrl())
      .set("Authorization", `Bearer ${outsiderToken}`)
      .set("Content-Type", "text/plain")
      .set("x-file-name", "notes.txt")
      .send(Buffer.from("foreign data"));

    expect(response.status).toBe(403);
    expect(storage.putAttachmentObject).not.toHaveBeenCalled();
  });

  it("returns a service error when object storage fails and stores no metadata", async () => {
    storage.putAttachmentObject.mockRejectedValueOnce(new Error("MinIO unavailable"));

    const response = await request(app)
      .post(taskUrl())
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Content-Type", "text/plain")
      .set("x-file-name", "failed.txt")
      .send(Buffer.from("unavailable"));

    expect(response.status).toBe(502);
    expect(response.body.message).toMatch(/storage is unavailable/i);
    expect(await prisma.attachment.count({
      where: { taskId, fileName: "failed.txt" },
    })).toBe(0);
  });

  it("validates attachment filenames and empty content", async () => {
    const badName = await request(app)
      .post(taskUrl())
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Content-Type", "text/plain")
      .set("x-file-name", "../unsafe.txt")
      .send(Buffer.from("x"));
    expect(badName.status).toBe(400);

    const empty = await request(app)
      .post(taskUrl())
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Content-Type", "text/plain")
      .set("x-file-name", "empty.txt")
      .send(Buffer.alloc(0));
    expect(empty.status).toBe(400);
  });
});
