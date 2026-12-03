import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { prisma } from "../../prisma/client.js";

const email = "platform-overview-test@worksphere.test";
const password = "SecurePassword123!";
let accessToken = "";
let userId = "";

beforeAll(async () => {
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    await prisma.refreshToken.deleteMany({
      where: { userId: existingUser.id },
    });
    await prisma.user.delete({ where: { id: existingUser.id } });
  }

  const registration = await request(app)
    .post("/api/v1/auth/register")
    .send({ name: "Platform Test", email, password });

  expect(registration.status).toBe(201);
  accessToken = registration.body.data.accessToken;
  userId = registration.body.data.user.id;
});

afterAll(async () => {
  if (!userId) return;

  await prisma.refreshToken.deleteMany({ where: { userId } });
  await prisma.user.delete({ where: { id: userId } });
});

describe("Platform overview API", () => {
  it("denies users without the platform admin role", async () => {
    const response = await request(app)
      .get("/api/v1/platform/overview")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(403);
  });

  it("serves aggregate counts to platform admins without tenant bypass", async () => {
    await prisma.user.update({
      where: { id: userId },
      data: { platformRole: "ADMIN" },
    });

    const response = await request(app)
      .get("/api/v1/platform/overview")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      users: expect.any(Number),
      organizations: expect.any(Number),
      projects: expect.any(Number),
      tasks: expect.any(Number),
    });
  });
});
