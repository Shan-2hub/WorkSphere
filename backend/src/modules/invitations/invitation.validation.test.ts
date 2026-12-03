import { describe, expect, it } from "vitest";
import {
  createInvitationSchema,
  invitationIdSchema,
  acceptInvitationSchema,
  listInvitationsQuerySchema,
} from "./invitation.validation";

describe("createInvitationSchema", () => {
  it("accepts a valid email", () => {
    expect(createInvitationSchema.safeParse({ email: "user@example.com" }).success).toBe(true);
  });

  it("trims and lowercases email", () => {
    expect(createInvitationSchema.parse({ email: "  USER@Example.COM  " }).email).toBe("user@example.com");
  });

  it("rejects invalid email", () => {
    expect(createInvitationSchema.safeParse({ email: "invalid-email" }).success).toBe(false);
  });

  it("defaults role to MEMBER", () => {
    expect(createInvitationSchema.parse({ email: "user@example.com" }).role).toBe("MEMBER");
  });

  it("accepts ADMIN role", () => {
    expect(createInvitationSchema.parse({ email: "user@example.com", role: "ADMIN" }).role).toBe("ADMIN");
  });

  it("accepts MEMBER role explicitly", () => {
    expect(createInvitationSchema.parse({ email: "user@example.com", role: "MEMBER" }).role).toBe("MEMBER");
  });

  it.each(["PROJECT_MANAGER", "AUDITOR"])("accepts %s role", (role) => {
    expect(
      createInvitationSchema.safeParse({ email: "user@example.com", role }).success,
    ).toBe(true);
  });

  it("rejects invalid role", () => {
    expect(createInvitationSchema.safeParse({ email: "user@example.com", role: "OWNER" }).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(createInvitationSchema.safeParse({ email: "user@example.com", extra: true }).success).toBe(false);
  });
});

describe("invitationIdSchema", () => {
  it("accepts a non-empty invitation ID", () => {
    expect(invitationIdSchema.safeParse({ invitationId: "inv_123" }).success).toBe(true);
  });

  it("rejects an empty invitation ID", () => {
    expect(invitationIdSchema.safeParse({ invitationId: "" }).success).toBe(false);
  });
});

describe("acceptInvitationSchema", () => {
  it("accepts a token of 32 characters", () => {
    expect(acceptInvitationSchema.safeParse({ token: "A".repeat(32) }).success).toBe(true);
  });

  it("rejects a token shorter than 32 characters", () => {
    expect(acceptInvitationSchema.safeParse({ token: "A".repeat(31) }).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(acceptInvitationSchema.safeParse({ token: "A".repeat(32), extra: true }).success).toBe(false);
  });
});

describe("listInvitationsQuerySchema", () => {
  it("applies default pagination", () => {
    expect(listInvitationsQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
    });
  });

  it.each(["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"])("accepts status %s", (status) => {
    expect(listInvitationsQuerySchema.safeParse({ status }).success).toBe(true);
  });

  it("rejects invalid status", () => {
    expect(listInvitationsQuerySchema.safeParse({ status: "INVALID" }).success).toBe(false);
  });

  it("coerces page and limit from strings", () => {
    const result = listInvitationsQuerySchema.parse({ page: "3", limit: "50" });

    expect(result.page).toBe(3);
    expect(result.limit).toBe(50);
  });

  it("rejects page zero", () => {
    expect(listInvitationsQuerySchema.safeParse({ page: 0 }).success).toBe(false);
  });

  it("rejects negative page", () => {
    expect(listInvitationsQuerySchema.safeParse({ page: -1 }).success).toBe(false);
  });

  it("rejects fractional page", () => {
    expect(listInvitationsQuerySchema.safeParse({ page: 1.5 }).success).toBe(false);
  });

  it("accepts limit of 100", () => {
    expect(listInvitationsQuerySchema.safeParse({ limit: 100 }).success).toBe(true);
  });

  it("rejects limit greater than 100", () => {
    expect(listInvitationsQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
  });

  it("rejects limit zero", () => {
    expect(listInvitationsQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
  });
});
