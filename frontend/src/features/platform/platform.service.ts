import { apiClient } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";

export interface PlatformOverview {
  users: number;
  organizations: number;
  projects: number;
  tasks: number;
}

export const platformService = {
  async getOverview(): Promise<PlatformOverview> {
    const response = await apiClient.get<ApiResponse<PlatformOverview>>(
      "/platform/overview",
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to load platform overview");
    }

    return response.data;
  },
};
