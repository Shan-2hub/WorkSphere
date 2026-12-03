import { apiClient } from "@/lib/api/client";

export interface ActivityActor {
  id: string;
  name: string | null;
  email: string;
}

export interface ActivityRecord {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor?: ActivityActor | null;
  metadata?: unknown;
}

interface ActivityResponse {
  success: boolean;
  data: ActivityRecord[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const activityService = {
  async getOrganizationActivity(
    organizationId: string,
    limit = 20,
  ): Promise<ActivityRecord[]> {
    const response = await apiClient.get<ActivityResponse>(
      `/organizations/${encodeURIComponent(organizationId)}/activity?page=1&limit=${limit}`,
    );

    if (!response.success || !Array.isArray(response.data)) {
      throw new Error("Failed to load workspace activity");
    }

    return response.data;
  },
};
