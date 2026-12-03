import { afterEach, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { createHash } from "node:crypto";
import { prisma } from "../../prisma/client.js";
import {
  changePassword,
  login,
  logout,
  register,
  rotateRefreshToken,
} from "./auth.service.js";

const testEmail = "auth-register-test@worksphere.test";

async function cleanup() {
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

afterEach(async () => {
  await cleanup();
});

describe("Auth Service - Registration", () => {
  it("creates a new user", async () => {
    const result = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    expect(result.user).toBeDefined();
    expect(result.user.name).toBe("Test User");
    expect(result.user.email).toBe(testEmail);
    expect(result.user.id).toBeTruthy();
  });

  it("stores a hashed password instead of the plain password", async () => {
    await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    const user = await prisma.user.findUnique({
      where: { email: testEmail },
    });

    expect(user).not.toBeNull();
    expect(user!.passwordHash).not.toBe("SecurePassword123!");
    expect(
      await bcrypt.compare("SecurePassword123!", user!.passwordHash),
    ).toBe(true);
  });

  it("returns valid access and refresh tokens", async () => {
    const result = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();

    const decoded = jwt.verify(
      result.accessToken,
      process.env.JWT_ACCESS_SECRET!,
    ) as jwt.JwtPayload;

    expect(decoded.sub).toBe(result.user.id);
  });

  it("stores only the hashed refresh token in the database", async () => {
    const result = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    const tokenHash = createHash("sha256")
      .update(result.refreshToken)
      .digest("hex");

    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    expect(storedToken).not.toBeNull();
    expect(storedToken!.userId).toBe(result.user.id);
    expect(storedToken!.revokedAt).toBeNull();
    expect(storedToken!.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("rejects registration when the email already exists", async () => {
    await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    await expect(
      register({
        name: "Duplicate User",
        email: testEmail,
        password: "AnotherPassword123!",
      }),
    ).rejects.toThrow("EMAIL_ALREADY_EXISTS");
  });
});

describe("Auth Service - Login", () => {
  it("logs in with valid credentials", async () => {
    await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    const result = await login({
      email: testEmail,
      password: "SecurePassword123!",
    });

    expect(result.user.email).toBe(testEmail);
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
  });

  it("rejects an incorrect password", async () => {
    await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    await expect(
      login({
        email: testEmail,
        password: "WrongPassword123!",
      }),
    ).rejects.toThrow("INVALID_CREDENTIALS");
  });

  it("rejects a nonexistent email", async () => {
    await expect(
      login({
        email: "nonexistent-auth-user@worksphere.test",
        password: "SecurePassword123!",
      }),
    ).rejects.toThrow("INVALID_CREDENTIALS");
  });

  it("rejects an inactive user", async () => {
    await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    await prisma.user.update({
      where: { email: testEmail },
      data: { isActive: false },
    });

    await expect(
      login({
        email: testEmail,
        password: "SecurePassword123!",
      }),
    ).rejects.toThrow("INVALID_CREDENTIALS");
  });
});
describe("Auth Service - Refresh Token Rotation", () => {
  it("rotates a valid refresh token", async () => {
    const registration = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    const rotated = await rotateRefreshToken(registration.refreshToken);

    expect(rotated.accessToken).toBeTruthy();
    expect(rotated.refreshToken).toBeTruthy();
    expect(rotated.refreshToken).not.toBe(registration.refreshToken);

    const oldHash = createHash("sha256")
      .update(registration.refreshToken)
      .digest("hex");

    const oldToken = await prisma.refreshToken.findUnique({
      where: { tokenHash: oldHash },
    });

    expect(oldToken).not.toBeNull();
    expect(oldToken!.revokedAt).not.toBeNull();
  });

  it("rejects reuse of the old refresh token", async () => {
    const registration = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    await rotateRefreshToken(registration.refreshToken);

    await expect(
      rotateRefreshToken(registration.refreshToken),
    ).rejects.toThrow("INVALID_REFRESH_TOKEN");
  });

  it("rejects an unknown refresh token", async () => {
    await expect(
      rotateRefreshToken("invalid-refresh-token"),
    ).rejects.toThrow("INVALID_REFRESH_TOKEN");
  });

  it("rejects an expired refresh token", async () => {
    const registration = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    const tokenHash = createHash("sha256")
      .update(registration.refreshToken)
      .digest("hex");

    await prisma.refreshToken.update({
      where: { tokenHash },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await expect(
      rotateRefreshToken(registration.refreshToken),
    ).rejects.toThrow("INVALID_REFRESH_TOKEN");
  });

  it("allows only one successful rotation during concurrent refresh requests", async () => {
    const registration = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    const results = await Promise.allSettled([
      rotateRefreshToken(registration.refreshToken),
      rotateRefreshToken(registration.refreshToken),
    ]);

    const successes = results.filter(
      (result) => result.status === "fulfilled",
    );

    const failures = results.filter(
      (result) => result.status === "rejected",
    );

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
  });
});
describe("Auth Service - Logout", () => {
  it("revokes a valid refresh token", async () => {
    const registration = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    const result = await logout(registration.refreshToken);

    expect(result.revoked).toBe(true);

    const tokenHash = createHash("sha256")
      .update(registration.refreshToken)
      .digest("hex");

    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    expect(storedToken).not.toBeNull();
    expect(storedToken!.revokedAt).not.toBeNull();
  });

  it("returns false for an unknown refresh token", async () => {
    const result = await logout("unknown-refresh-token");

    expect(result.revoked).toBe(false);
  });

  it("does not revoke an already revoked token again", async () => {
    const registration = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    const firstLogout = await logout(registration.refreshToken);
    const secondLogout = await logout(registration.refreshToken);

    expect(firstLogout.revoked).toBe(true);
    expect(secondLogout.revoked).toBe(false);
  });
});

describe("Auth Service - Password changes", () => {
  it("updates the password and revokes existing refresh tokens atomically", async () => {
    const registration = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    const tokenHash = createHash("sha256")
      .update(registration.refreshToken)
      .digest("hex");

    await changePassword(
      registration.user.id,
      "SecurePassword123!",
      "NewSecurePassword123!",
    );

    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    expect(storedToken?.revokedAt).not.toBeNull();
    await expect(
      login({ email: testEmail, password: "SecurePassword123!" }),
    ).rejects.toThrow("INVALID_CREDENTIALS");
    await expect(
      login({ email: testEmail, password: "NewSecurePassword123!" }),
    ).resolves.toMatchObject({ user: { email: testEmail } });
  });

  it("does not revoke tokens when the current password is invalid", async () => {
    const registration = await register({
      name: "Test User",
      email: testEmail,
      password: "SecurePassword123!",
    });

    await expect(
      changePassword(
        registration.user.id,
        "WrongPassword123!",
        "NewSecurePassword123!",
      ),
    ).rejects.toThrow("INVALID_CURRENT_PASSWORD");

    const tokenHash = createHash("sha256")
      .update(registration.refreshToken)
      .digest("hex");
    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    expect(storedToken?.revokedAt).toBeNull();
  });
});
