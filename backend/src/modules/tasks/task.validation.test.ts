import { describe, expect, it } from "vitest";
import { TaskPriority, TaskStatus } from "@prisma/client";
import { createTaskSchema, updateTaskSchema, taskIdSchema } from "./task.validation";

describe("createTaskSchema", () => {
  const validTask = {
    title: "Complete backend API",
  };

  it("accepts a valid task with only required fields", () => {
    expect(createTaskSchema.safeParse(validTask).success).toBe(true);
  });

  it("trims whitespace from the title", () => {
    const result = createTaskSchema.parse({
      title: "  Complete backend API  ",
    });

    expect(result.title).toBe("Complete backend API");
  });

  it("rejects titles shorter than 2 characters", () => {
    expect(createTaskSchema.safeParse({ title: "A" }).success).toBe(false);
  });

  it("rejects titles longer than 200 characters", () => {
    expect(createTaskSchema.safeParse({ title: "A".repeat(201) }).success).toBe(false);
  });

  it("accepts valid priorities", () => {
    for (const priority of Object.values(TaskPriority)) {
      expect(
        createTaskSchema.safeParse({ title: "Valid task", priority }).success,
      ).toBe(true);
    }
  });

  it("rejects an invalid priority", () => {
    expect(
      createTaskSchema.safeParse({ title: "Valid task", priority: "INVALID" }).success,
    ).toBe(false);
  });

  it("accepts a valid due date", () => {
    expect(
      createTaskSchema.safeParse({
        title: "Valid task",
        dueDate: "2027-01-15",
      }).success,
    ).toBe(true);
  });

  it("accepts a milestone association", () => {
    expect(
      createTaskSchema.safeParse({
        title: "Valid task",
        milestoneId: "milestone-id",
      }).success,
    ).toBe(true);
  });

  it("rejects unknown fields", () => {
    expect(
      createTaskSchema.safeParse({
        title: "Valid task",
        unknownField: "unexpected",
      }).success,
    ).toBe(false);
  });
});

describe("updateTaskSchema", () => {
  it("accepts a valid title update with expectedVersion", () => {
    expect(
      updateTaskSchema.safeParse({
        title: "Updated task title",
        expectedVersion: 1,
      }).success,
    ).toBe(true);
  });

  it("accepts every valid task status", () => {
    for (const status of Object.values(TaskStatus)) {
      expect(
        updateTaskSchema.safeParse({
          status,
          expectedVersion: 1,
        }).success,
      ).toBe(true);
    }
  });

  it("rejects an invalid status", () => {
    expect(
      updateTaskSchema.safeParse({
        status: "INVALID",
        expectedVersion: 1,
      }).success,
    ).toBe(false);
  });

  it("accepts null for nullable fields", () => {
    expect(
      updateTaskSchema.safeParse({
        description: null,
        assigneeId: null,
        dueDate: null,
        milestoneId: null,
        expectedVersion: 1,
      }).success,
    ).toBe(true);
  });

  it("rejects expectedVersion of zero", () => {
    expect(
      updateTaskSchema.safeParse({
        title: "Updated task",
        expectedVersion: 0,
      }).success,
    ).toBe(false);
  });

  it("rejects negative expectedVersion", () => {
    expect(
      updateTaskSchema.safeParse({
        title: "Updated task",
        expectedVersion: -1,
      }).success,
    ).toBe(false);
  });

  it("rejects non-integer expectedVersion", () => {
    expect(
      updateTaskSchema.safeParse({
        title: "Updated task",
        expectedVersion: 1.5,
      }).success,
    ).toBe(false);
  });

  it("rejects an update containing only expectedVersion", () => {
    expect(
      updateTaskSchema.safeParse({
        expectedVersion: 1,
      }).success,
    ).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      updateTaskSchema.safeParse({
        title: "Updated task",
        expectedVersion: 1,
        unexpected: true,
      }).success,
    ).toBe(false);
  });
});

describe("taskIdSchema", () => {
  it("accepts a non-empty task ID", () => {
    expect(taskIdSchema.safeParse({ taskId: "task_123" }).success).toBe(true);
  });

  it("rejects an empty task ID", () => {
    expect(taskIdSchema.safeParse({ taskId: "" }).success).toBe(false);
  });
});
