import { z } from "zod";

export const webhookEventSchema = z
  .object({
    eventId: z.string().trim().min(1).max(200),
    type: z.literal("organization.integration.ping"),
    organizationId: z.string().trim().min(1).max(128),
    data: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

export type WebhookEvent = z.infer<typeof webhookEventSchema>;
