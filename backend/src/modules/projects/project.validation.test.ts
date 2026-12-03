import { describe, expect, it } from "vitest";
import { createProjectSchema, updateProjectSchema } from "./project.validation";

describe("createProjectSchema", () => {
  it("accepts valid project data", () => {
    expect(
      createProjectSchema.safeParse({ name: "WorkSphere" }).success,
    ).toBe(true);
  });

  it("trims project name", () => {
    const result = createProjectSchema.parse({ name: "  WorkSphere  " });
    expect(result.name).toBe("WorkSphere");
  });

  it("rejects names shorter than 2 characters", () => {
    expect(createProjectSchema.safeParse({ name: "A" }).success).toBe(false);
  });

  it("rejects names longer than 100 characters", () => {
    expect(createProjectSchema.safeParse({ name: "A".repeat(101) }).success).toBe(false);
  });

  it("rejects descriptions longer than 2000 characters", () => {
    expect(
      createProjectSchema.safeParse({
        name: "Project",
        description: "A".repeat(2001),
      }).success,
    ).toBe(false);
  });

  it("accepts valid hexadecimal colors", () => {
    expect(
      createProjectSchema.safeParse({ name: "Project", color: "#AABBCC" }).success,
    ).toBe(true);
  });

  it("rejects invalid hexadecimal colors", () => {
    for (const color of ["red", "#FFF", "#GGGGGG", "AABBCC"]) {
      expect(createProjectSchema.safeParse({ name: "Project", color }).success).toBe(false);
    }
  });

  it("accepts due date after start date", () => {
    expect(
      createProjectSchema.safeParse({
        name: "Project",
        startDate: "2027-01-01",
        dueDate: "2027-02-01",
      }).success,
    ).toBe(true);
  });

  it("rejects due date before start date", () => {
    expect(
      createProjectSchema.safeParse({
        name: "Project",
        startDate: "2027-02-01",
        dueDate: "2027-01-01",
      }).success,
    ).toBe(false);
  });

  it("accepts a due date when start date is omitted", () => {
    expect(
      createProjectSchema.safeParse({
        name: "Project",
        dueDate: "2027-02-01",
      }).success,
    ).toBe(true);
  });

  it("rejects unknown fields", () => {
    expect(
      createProjectSchema.safeParse({
        name: "Project",
        unknownField: true,
      }).success,
    ).toBe(false);
  });
});

describe("updateProjectSchema", () => {
  it("accepts a valid name update", () => {
    expect(updateProjectSchema.safeParse({ name: "Updated project" }).success).toBe(true);
  });

  it("accepts valid project statuses", () => {
    for (const status of ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED"]) {
      expect(updateProjectSchema.safeParse({ status }).success).toBe(true);
    }
  });

  it("rejects invalid project status", () => {
    expect(updateProjectSchema.safeParse({ status: "INVALID" }).success).toBe(false);
  });

  it("accepts null for description and dates", () => {
    expect(
      updateProjectSchema.safeParse({
        description: null,
        startDate: null,
        dueDate: null,
      }).success,
    ).toBe(true);
  });

  it("rejects an empty update", () => {
    expect(updateProjectSchema.safeParse({}).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      updateProjectSchema.safeParse({
        name: "Updated",
        unexpected: true,
      }).success,
    ).toBe(false);
  });

  it("rejects invalid color during update", () => {
    expect(updateProjectSchema.safeParse({ color: "blue" }).success).toBe(false);
  });
});
