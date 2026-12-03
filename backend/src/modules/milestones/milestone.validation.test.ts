import { describe, expect, it } from "vitest";
import {
  createMilestoneSchema,
  updateMilestoneSchema,
} from "./milestone.validation";

describe("createMilestoneSchema", () => {
  it("accepts valid milestone data", () => {
    expect(
      createMilestoneSchema.safeParse({ title: "Phase One" }).success,
    ).toBe(true);
  });

  it("trims milestone title", () => {
    const result = createMilestoneSchema.parse({ title: "  Phase One  " });
    expect(result.title).toBe("Phase One");
  });

  it("rejects titles shorter than 2 characters", () => {
    expect(createMilestoneSchema.safeParse({ title: "A" }).success).toBe(false);
  });

  it("rejects titles longer than 100 characters", () => {
    expect(createMilestoneSchema.safeParse({ title: "A".repeat(101) }).success).toBe(false);
  });

  it("rejects descriptions longer than 2000 characters", () => {
    expect(
      createMilestoneSchema.safeParse({
        title: "Phase One",
        description: "A".repeat(2001),
      }).success,
    ).toBe(false);
  });

  it("accepts an omitted dueDate", () => {
    expect(createMilestoneSchema.safeParse({ title: "Phase One" }).success).toBe(true);
  });

  it("accepts null dueDate", () => {
    expect(
      createMilestoneSchema.safeParse({
        title: "Phase One",
        dueDate: null,
      }).success,
    ).toBe(true);
  });

  it("accepts a valid dueDate", () => {
    expect(
      createMilestoneSchema.safeParse({
        title: "Phase One",
        dueDate: "2027-05-15",
      }).success,
    ).toBe(true);
  });

  it("rejects invalid dueDate", () => {
    expect(
      createMilestoneSchema.safeParse({
        title: "Phase One",
        dueDate: "not-a-date",
      }).success,
    ).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      createMilestoneSchema.safeParse({
        title: "Phase One",
        unknownField: "unexpected",
      }).success,
    ).toBe(false);
  });
});

describe("updateMilestoneSchema", () => {
  it("accepts a title update", () => {
    expect(updateMilestoneSchema.safeParse({ title: "Updated phase" }).success).toBe(true);
  });

  it("accepts all valid milestone statuses", () => {
    for (const status of ["PENDING", "IN_PROGRESS", "COMPLETED"]) {
      expect(updateMilestoneSchema.safeParse({ status }).success).toBe(true);
    }
  });

  it("rejects invalid status", () => {
    expect(updateMilestoneSchema.safeParse({ status: "INVALID" }).success).toBe(false);
  });

  it("accepts null description", () => {
    expect(updateMilestoneSchema.safeParse({ description: null }).success).toBe(true);
  });

  it("accepts null dueDate", () => {
    expect(updateMilestoneSchema.safeParse({ dueDate: null }).success).toBe(true);
  });

  it("accepts valid dueDate", () => {
    expect(
      updateMilestoneSchema.safeParse({ dueDate: "2027-05-15" }).success,
    ).toBe(true);
  });

  it("rejects invalid dueDate", () => {
    expect(
      updateMilestoneSchema.safeParse({ dueDate: "invalid-date" }).success,
    ).toBe(false);
  });

  it("rejects empty updates", () => {
    expect(updateMilestoneSchema.safeParse({}).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      updateMilestoneSchema.safeParse({
        title: "Updated phase",
        unexpected: true,
      }).success,
    ).toBe(false);
  });
});
