import { afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import app from "./app.js";
import { prisma } from "./prisma/client.js";

const testEmail = "auth-api-integration@worksphere.test";
const testPassword = "SecurePassword123!";

async function cleanupTestUser() {
  const user = await prisma.user.findUnique({
    where: { email: testEmail },
    select: { id: true },
  });

  if (user) {
    await prisma.refreshToken.deleteMany({
      where: { userId: user.id },
    });

    await prisma.user.delete({
      where: { id: user.id },
    });
  }
}

async function createTestAccount() {
  return request(app)
    .post("/api/v1/auth/register")
    .send({
      name: "Integration Test User",
      email: testEmail,
      password: testPassword,
    });
}

afterEach(async () => {
  await cleanupTestUser();
});

describe("API Integration Tests", () => {
  describe("Health endpoint", () => {
    it("returns healthy status when the database is connected", async () => {
      const response = await request(app).get("/api/v1/health");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.service).toBe("WorkSphere API");
      expect(response.body.status).toBe("healthy");
      expect(response.body.database).toBe("connected");
      expect(response.body.timestamp).toBeTruthy();
      expect(response.headers["x-request-id"]).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    });
  });

  describe("Authentication API", () => {
    it("registers a new user successfully", async () => {
      const response = await createTestAccount();

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe(testEmail);
      expect(response.body.data.accessToken).toBeTruthy();
      expect(response.body.data.refreshToken).toBeTruthy();
    });

    it("rejects invalid registration data", async () => {
      const response = await request(app)
        .post("/api/v1/auth/register")
        .send({
          name: "",
          email: "invalid-email",
          password: "123",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("rejects duplicate registration", async () => {
      await createTestAccount();

      const response = await request(app)
        .post("/api/v1/auth/register")
        .send({
          name: "Another User",
          email: testEmail,
          password: testPassword,
        });

      expect(response.status).toBe(409);
    });

    it("logs in successfully", async () => {
      await createTestAccount();

      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: testEmail,
          password: testPassword,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.accessToken).toBeTruthy();
      expect(response.body.data.refreshToken).toBeTruthy();
    });

    it("rejects invalid login credentials", async () => {
      await createTestAccount();

      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: testEmail,
          password: "WrongPassword123!",
        });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it("refreshes tokens successfully", async () => {
      const registration = await createTestAccount();

      const response = await request(app)
        .post("/api/v1/auth/refresh")
        .send({
          refreshToken: registration.body.data.refreshToken,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.accessToken).toBeTruthy();
      expect(response.body.data.refreshToken).toBeTruthy();
      expect(response.body.data.refreshToken).not.toBe(
        registration.body.data.refreshToken,
      );
    });

    it("rejects an invalid refresh token", async () => {
      const response = await request(app)
        .post("/api/v1/auth/refresh")
        .send({
          refreshToken: "invalid-refresh-token",
        });

      expect(response.status).toBe(401);
    });

    it("logs out successfully", async () => {
      const registration = await createTestAccount();

      const response = await request(app)
        .post("/api/v1/auth/logout")
        .send({
          refreshToken: registration.body.data.refreshToken,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("returns the authenticated user's profile", async () => {
      const registration = await createTestAccount();

      const response = await request(app)
        .get("/api/v1/auth/me")
        .set(
          "Authorization",
          `Bearer ${registration.body.data.accessToken}`,
        );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.email).toBe(testEmail);
      expect(response.body.data.platformRole).toBe("USER");
    });

    it("rejects access to profile without authentication", async () => {
      const response = await request(app).get("/api/v1/auth/me");

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });
});