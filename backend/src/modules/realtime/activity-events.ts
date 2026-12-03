import type { Prisma } from "@prisma/client";

export interface RealtimeActivityEvent {
  id: string;
  organizationId: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: Date;
}

export async function publishRealtimeActivity(
  transaction: Prisma.TransactionClient,
  event: RealtimeActivityEvent,
) {
  await transaction.$executeRaw`
    SELECT pg_notify(
      'worksphere_activity',
      ${JSON.stringify({
        ...event,
        createdAt: event.createdAt.toISOString(),
      })}
    )
  `;
}
