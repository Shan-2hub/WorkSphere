import { describe, expect, it } from "vitest";
import {
  createTeamSchema,
  updateTeamSchema,
  teamIdSchema,
  addTeamMemberSchema,
  updateTeamMemberRoleSchema,
} from "./team.validation";

describe("createTeamSchema", () => {
  it("accepts valid team data", () => {
    expect(createTeamSchema.safeParse({ name: "Engineering" }).success).toBe(true);
  });

  it("trims team name", () => {
    expect(createTeamSchema.parse({ name: "  Engineering  " }).name).toBe("Engineering");
  });

  it("rejects names shorter than 2 characters", () => {
    expect(createTeamSchema.safeParse({ name: "A" }).success).toBe(false);
  });

  it("rejects names longer than 100 characters", () => {
    expect(createTeamSchema.safeParse({ name: "A".repeat(101) }).success).toBe(false);
  });

  it("trims description", () => {
    const result = createTeamSchema.parse({
      name: "Engineering",
      description: "  Backend team  ",
    });

    expect(result.description).toBe("Backend team");
  });

  it("rejects descriptions longer than 2000 characters", () => {
    expect(
      createTeamSchema.safeParse({
        name: "Engineering",
        description: "A".repeat(2001),
      }).success,
    ).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      createTeamSchema.safeParse({
        name: "Engineering",
        extra: true,
      }).success,
    ).toBe(false);
  });
});

describe("updateTeamSchema", () => {
  it("accepts a name update", () => {
    expect(updateTeamSchema.safeParse({ name: "Platform" }).success).toBe(true);
  });

  it("accepts null description", () => {
    expect(updateTeamSchema.safeParse({ description: null }).success).toBe(true);
  });

  it("rejects empty updates", () => {
    expect(updateTeamSchema.safeParse({}).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      updateTeamSchema.safeParse({
        name: "Platform",
        extra: true,
      }).success,
    ).toBe(false);
  });
});

describe("teamIdSchema", () => {
  it("accepts a non-empty team ID", () => {
    expect(teamIdSchema.safeParse({ teamId: "team_123" }).success).toBe(true);
  });

  it("rejects an empty team ID", () => {
    expect(teamIdSchema.safeParse({ teamId: "" }).success).toBe(false);
  });
});

describe("addTeamMemberSchema", () => {
  it("accepts a user ID and defaults role to MEMBER", () => {
    const result = addTeamMemberSchema.parse({ userId: "user_123" });

    expect(result.role).toBe("MEMBER");
  });

  it("accepts LEAD role", () => {
    expect(
      addTeamMemberSchema.parse({ userId: "user_123", role: "LEAD" }).role,
    ).toBe("LEAD");
  });

  it("accepts MEMBER role explicitly", () => {
    expect(
      addTeamMemberSchema.parse({ userId: "user_123", role: "MEMBER" }).role,
    ).toBe("MEMBER");
  });

  it("rejects empty user ID", () => {
    expect(addTeamMemberSchema.safeParse({ userId: "" }).success).toBe(false);
  });

  it("rejects invalid role", () => {
    expect(
      addTeamMemberSchema.safeParse({ userId: "user_123", role: "ADMIN" }).success,
    ).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      addTeamMemberSchema.safeParse({
        userId: "user_123",
        extra: true,
      }).success,
    ).toBe(false);
  });
});

describe("updateTeamMemberRoleSchema", () => {
  it("accepts LEAD role", () => {
    expect(updateTeamMemberRoleSchema.safeParse({ role: "LEAD" }).success).toBe(true);
  });

  it("accepts MEMBER role", () => {
    expect(updateTeamMemberRoleSchema.safeParse({ role: "MEMBER" }).success).toBe(true);
  });

  it("rejects invalid role", () => {
    expect(updateTeamMemberRoleSchema.safeParse({ role: "ADMIN" }).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      updateTeamMemberRoleSchema.safeParse({
        role: "LEAD",
        extra: true,
      }).success,
    ).toBe(false);
  });
});
