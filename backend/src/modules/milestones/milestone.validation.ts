import { z } from "zod";

const dueDateSchema = z.preprocess(
  (value) => (value === null ? null : value),
  z.coerce.date().nullable().optional(),
);

export const createMilestoneSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Milestone title must be at least 2 characters")
    .max(100),

  description: z.string().trim().max(2000).optional(),

  dueDate: dueDateSchema,
}).strict();

export const updateMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),

  description: z.string().trim().max(2000).nullable().optional(),

  status: z.enum([
    "PENDING",
    "IN_PROGRESS",
    "COMPLETED",
  ]).optional(),

  dueDate: dueDateSchema,
}).strict().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" },
);

export type CreateMilestoneInput = z.infer<typeof createMilestoneSchema>;
export type UpdateMilestoneInput = z.infer<typeof updateMilestoneSchema>;