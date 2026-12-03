import { ActivityQuery } from "./activity.validation";
import {
  findOrganizationActivity,
  findOrganizationMembership,
} from "./activity.repository";

export async function getOrganizationActivity(
  organizationId: string,
  userId: string,
  query: ActivityQuery,
) {
  // Verify organization membership
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership) {
    throw new Error("FORBIDDEN");
  }

  return findOrganizationActivity(organizationId, query);
}