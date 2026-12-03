import { apiClient } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import {
  dispatchWorkspaceEvent,
  WORKSPACE_ACTIVITY_CHANGED,
} from "@/lib/events/workspace-events";

export type MilestoneStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED";

export interface Milestone {
  id: string;
  organizationId: string;
  projectId: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  status: MilestoneStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MilestoneInput {
  title: string;
  description?: string;
  dueDate?: string | null;
}

export const milestoneService = {
  async list(organizationId: string, projectId: string): Promise<Milestone[]> {
    const response = await apiClient.get<ApiResponse<Milestone[]>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/milestones`,
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch milestones");
    }

    return response.data;
  },

  async create(
    organizationId: string,
    projectId: string,
    input: MilestoneInput,
  ): Promise<Milestone> {
    const response = await apiClient.post<ApiResponse<Milestone>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/milestones`,
      input,
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to create milestone");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },

  async update(
    organizationId: string,
    projectId: string,
    milestoneId: string,
    input: Partial<MilestoneInput> & { status?: MilestoneStatus },
  ): Promise<Milestone> {
    const response = await apiClient.patch<ApiResponse<Milestone>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}`,
      input,
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to update milestone");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },

  async remove(
    organizationId: string,
    projectId: string,
    milestoneId: string,
  ): Promise<void> {
    const response = await apiClient.delete<ApiResponse<Milestone>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}`,
    );

    if (!response.success) {
      throw new Error(response.message || "Failed to delete milestone");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
  },
};
