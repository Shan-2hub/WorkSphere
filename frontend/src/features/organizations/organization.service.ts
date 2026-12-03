import { apiClient } from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";
import type { ApiResponse } from "@/lib/api/types";
import {
  dispatchWorkspaceEvent,
  WORKSPACE_ACTIVITY_CHANGED,
  WORKSPACE_ORGANIZATIONS_CHANGED,
} from "@/lib/events/workspace-events";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  role: "OWNER" | "ADMIN" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR";
  joinedAt: string;
  createdAt: string;
}

export interface OrganizationDetails extends Organization {
  ownerId: string;
  isArchived: boolean;
  updatedAt: string;
}

export interface CreateOrganizationInput {
  name: string;
}

export interface UpdateOrganizationInput {
  name: string;
}

export const organizationService = {
  async getOrganizations(): Promise<Organization[]> {
    const response = await apiClient.get<ApiResponse<Organization[]>>(
      API_ENDPOINTS.organizations
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch organizations");
    }

    return response.data;
  },

  async getOrganization(organizationId: string): Promise<OrganizationDetails> {
    const response = await apiClient.get<ApiResponse<OrganizationDetails>>(
      `${API_ENDPOINTS.organizations}/${encodeURIComponent(organizationId)}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch organization");
    }

    return response.data;
  },

  async createOrganization(
    input: CreateOrganizationInput
  ): Promise<OrganizationDetails> {
    const response = await apiClient.post<ApiResponse<OrganizationDetails>>(
      API_ENDPOINTS.organizations,
      input
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to create organization");
    }

    dispatchWorkspaceEvent(WORKSPACE_ORGANIZATIONS_CHANGED);
    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },

  async updateOrganization(
    organizationId: string,
    input: UpdateOrganizationInput
  ): Promise<OrganizationDetails> {
    const response = await apiClient.patch<ApiResponse<OrganizationDetails>>(
      `${API_ENDPOINTS.organizations}/${encodeURIComponent(organizationId)}`,
      input
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to update organization");
    }

    dispatchWorkspaceEvent(WORKSPACE_ORGANIZATIONS_CHANGED);
    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },

  async archiveOrganization(organizationId: string): Promise<OrganizationDetails> {
    const response = await apiClient.delete<ApiResponse<OrganizationDetails>>(
      `${API_ENDPOINTS.organizations}/${encodeURIComponent(organizationId)}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to archive organization");
    }

    dispatchWorkspaceEvent(WORKSPACE_ORGANIZATIONS_CHANGED);
    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },
};
