import { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import type { WebhookEvent } from "./webhook.validation.js";

const PROVIDER = "worksphere-integrations";

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002";
}

async function findDuplicate(eventId: string, organizationId: string) {
  const existing = await prisma.integrationWebhookEvent.findUnique({
    where: {
      provider_eventId: { provider: PROVIDER, eventId },
    },
    select: { organizationId: true, eventType: true },
  });
  if (!existing) return undefined;
  if (
    existing.organizationId !== organizationId ||
    existing.eventType !== "organization.integration.ping"
  ) {
    throw new Error("WEBHOOK_EVENT_ID_CONFLICT");
  }
  return { duplicate: true };
}

export async function processWebhookEvent(event: WebhookEvent) {
  const duplicate = await findDuplicate(event.eventId, event.organizationId);
  if (duplicate) return duplicate;

  try {
    await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.findUnique({
        where: { id: event.organizationId },
        select: { id: true },
      });
      if (!organization) throw new Error("ORGANIZATION_NOT_FOUND");

      await tx.integrationWebhookEvent.create({
        data: {
          provider: PROVIDER,
          eventId: event.eventId,
          organizationId: event.organizationId,
          eventType: event.type,
          payload: event as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: event.organizationId,
          action: "INTEGRATION_WEBHOOK_RECEIVED",
          entityType: "WEBHOOK_EVENT",
          entityId: event.eventId,
          metadata: { provider: PROVIDER, eventType: event.type },
        },
      });
    });
    return { duplicate: false };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const racedDuplicate = await findDuplicate(
        event.eventId,
        event.organizationId,
      );
      if (racedDuplicate) return racedDuplicate;
    }
    throw error;
  }
}
