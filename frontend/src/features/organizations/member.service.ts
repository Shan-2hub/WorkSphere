import { apiClient } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";

export interface OrganizationMember {
  id: string;
  name: string;
  email: string;
  role: "OWNER" | "ADMIN" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR";
  joinedAt: string;
}

export const organizationMemberService = {
  async list(organizationId: string): Promise<OrganizationMember[]> {
    const response = await apiClient.get<ApiResponse<OrganizationMember[]>>(
      `/organizations/${encodeURIComponent(organizationId)}/members`,
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch organization members");
    }

    return response.data;
  },
};
