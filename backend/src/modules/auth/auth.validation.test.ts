
import { describe, expect, it } from "vitest";
import {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
} from "./auth.validation";

describe("registerSchema", () => {
  it("accepts valid registration data", () => {
    const result = registerSchema.safeParse({
      name: "Shan",
      email: "shan@example.com",
      password: "password123",
    });

    expect(result.success).toBe(true);
  });

  it("trims the name and email", () => {
    const result = registerSchema.parse({
      name: "  Shan  ",
      email: "  SHAN@EXAMPLE.COM  ",
      password: "password123",
    });

    expect(result.name).toBe("Shan");
    expect(result.email).toBe("shan@example.com");
  });

  it("rejects names shorter than 2 characters", () => {
    const result = registerSchema.safeParse({
      name: "A",
      email: "shan@example.com",
      password: "password123",
    });

    expect(result.success).toBe(false);
  });

  it("rejects names longer than 80 characters", () => {
    const result = registerSchema.safeParse({
      name: "A".repeat(81),
      email: "shan@example.com",
      password: "password123",
    });

    expect(result.success).toBe(false);
  });

  it("rejects invalid emails", () => {
    const result = registerSchema.safeParse({
      name: "Shan",
      email: "invalid-email",
      password: "password123",
    });

    expect(result.success).toBe(false);
  });

  it("rejects passwords shorter than 8 characters", () => {
    const result = registerSchema.safeParse({
      name: "Shan",
      email: "shan@example.com",
      password: "1234567",
    });

    expect(result.success).toBe(false);
  });

  it("rejects passwords longer than 72 characters", () => {
    const result = registerSchema.safeParse({
      name: "Shan",
      email: "shan@example.com",
      password: "a".repeat(73),
    });

    expect(result.success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("accepts valid login data", () => {
    const result = loginSchema.safeParse({
      email: "shan@example.com",
      password: "password123",
    });

    expect(result.success).toBe(true);
  });

  it("normalizes email to lowercase and trims whitespace", () => {
    const result = loginSchema.parse({
      email: "  SHAN@EXAMPLE.COM  ",
      password: "password123",
    });

    expect(result.email).toBe("shan@example.com");
  });

  it("rejects invalid email", () => {
    const result = loginSchema.safeParse({
      email: "invalid-email",
      password: "password123",
    });

    expect(result.success).toBe(false);
  });

  it("rejects empty password", () => {
    const result = loginSchema.safeParse({
      email: "shan@example.com",
      password: "",
    });

    expect(result.success).toBe(false);
  });
});

describe("updateProfileSchema", () => {
  it("accepts a valid profile name", () => {
    const result = updateProfileSchema.safeParse({
      name: "Shan Sundaram",
    });

    expect(result.success).toBe(true);
  });

  it("trims whitespace from the profile name", () => {
    const result = updateProfileSchema.parse({
      name: "  Shan  ",
    });

    expect(result.name).toBe("Shan");
  });

  it("rejects names shorter than 2 characters", () => {
    const result = updateProfileSchema.safeParse({
      name: "A",
    });

    expect(result.success).toBe(false);
  });

  it("rejects names longer than 100 characters", () => {
    const result = updateProfileSchema.safeParse({
      name: "A".repeat(101),
    });

    expect(result.success).toBe(false);
  });

  it("rejects missing profile names", () => {
    const result = updateProfileSchema.safeParse({});

    expect(result.success).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("accepts valid password change data", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "OldPassword123!",
      newPassword: "NewPassword123!",
    });

    expect(result.success).toBe(true);
  });

  it("rejects an empty current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "",
      newPassword: "NewPassword123!",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a new password shorter than 8 characters", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "OldPassword123!",
      newPassword: "short",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a new password longer than 128 characters", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "OldPassword123!",
      newPassword: "A".repeat(129),
    });

    expect(result.success).toBe(false);
  });

  it("rejects missing password fields", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "OldPassword123!",
    });

    expect(result.success).toBe(false);
  });
});
