import { prisma } from "../../prisma/client";
import { ActivityQuery } from "./activity.validation";

export async function findOrganizationActivity(
  organizationId: string,
  query: ActivityQuery
) {
  const where = {
    organizationId,
    ...(query.action ? { action: query.action } : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [activities, total] = await prisma.$transaction([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: query.limit,
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.activityLog.count({ where }),
  ]);

  return {
    activities,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export function findOrganizationMembership(
  organizationId: string,
  userId: string,
) {
  return prisma.membership.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId,
      },
    },
  });
}
