import { z } from "zod";

export const attachmentParamsSchema = z.object({
  organizationId: z.string().min(1).max(128),
  projectId: z.string().min(1).max(128),
  taskId: z.string().min(1).max(128),
  attachmentId: z.string().min(1).max(128).optional(),
});

export const attachmentFileNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((value) => !/[\u0000-\u001f\u007f/\\]/.test(value), {
    message: "File name contains invalid characters",
  });

export const attachmentMimeTypeSchema = z
  .string()
  .min(1)
  .max(127)
  .regex(/^[\w!#$&^_.+-]+\/[\w!#$&^_.+-]+$/);

export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;
