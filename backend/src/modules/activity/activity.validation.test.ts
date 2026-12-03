import { describe, expect, it } from "vitest";
import { activityQuerySchema } from "./activity.validation";

describe("activityQuerySchema", () => {
  it("applies default pagination values", () => {
    expect(activityQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
    });
  });

  it("coerces page from string to number", () => {
    expect(activityQuerySchema.parse({ page: "3" }).page).toBe(3);
  });

  it("coerces limit from string to number", () => {
    expect(activityQuerySchema.parse({ limit: "50" }).limit).toBe(50);
  });

  it("accepts valid pagination values", () => {
    expect(activityQuerySchema.safeParse({ page: 2, limit: 10 }).success).toBe(true);
  });

  it("rejects page zero", () => {
    expect(activityQuerySchema.safeParse({ page: 0 }).success).toBe(false);
  });

  it("rejects negative page", () => {
    expect(activityQuerySchema.safeParse({ page: -1 }).success).toBe(false);
  });

  it("rejects fractional page", () => {
    expect(activityQuerySchema.safeParse({ page: 1.5 }).success).toBe(false);
  });

  it("rejects non-numeric page", () => {
    expect(activityQuerySchema.safeParse({ page: "abc" }).success).toBe(false);
  });

  it("accepts limit of 100", () => {
    expect(activityQuerySchema.safeParse({ limit: 100 }).success).toBe(true);
  });

  it("rejects limit greater than 100", () => {
    expect(activityQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
  });

  it("rejects limit zero", () => {
    expect(activityQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
  });

  it("trims action", () => {
    expect(activityQuerySchema.parse({ action: "  TASK_CREATED  " }).action).toBe("TASK_CREATED");
  });

  it("rejects empty action", () => {
    expect(activityQuerySchema.safeParse({ action: "" }).success).toBe(false);
  });

  it("rejects whitespace-only action", () => {
    expect(activityQuerySchema.safeParse({ action: "   " }).success).toBe(false);
  });

  it("trims entityType", () => {
    expect(activityQuerySchema.parse({ entityType: "  TASK  " }).entityType).toBe("TASK");
  });

  it("rejects empty entityType", () => {
    expect(activityQuerySchema.safeParse({ entityType: "" }).success).toBe(false);
  });

  it("rejects whitespace-only entityType", () => {
    expect(activityQuerySchema.safeParse({ entityType: "   " }).success).toBe(false);
  });
});
