import { apiClient } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import {
  dispatchWorkspaceEvent,
  WORKSPACE_ACTIVITY_CHANGED,
  WORKSPACE_PROJECTS_CHANGED,
} from "@/lib/events/workspace-events";

export interface Project {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  color: string;
  startDate: string | null;
  dueDate: string | null;
  status: "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  color?: string;
  startDate?: string;
  dueDate?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  color?: string;
  startDate?: string;
  dueDate?: string;
  status?: Project["status"];
}

export interface ListProjectsOptions {
  page?: number;
  limit?: number;
}

export const projectService = {
  async getProjects(
    organizationId: string,
    options: ListProjectsOptions = {},
  ): Promise<Project[]> {
    const query = new URLSearchParams();
    if (options.page !== undefined) query.set("page", String(options.page));
    if (options.limit !== undefined) query.set("limit", String(options.limit));
    const serializedQuery = query.toString();
    const queryString = serializedQuery ? `?${serializedQuery}` : "";

    const response = await apiClient.get<ApiResponse<Project[]>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects${queryString}`
    );

    if (!response.success || !response.data) {
      throw new Error("Failed to fetch projects");
    }

    return response.data;
  },

  async getAllProjects(organizationId: string): Promise<Project[]> {
    const projects: Project[] = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
      const query = new URLSearchParams({ page: String(page), limit: "100" });
      const response = await apiClient.get<ApiResponse<Project[]>>(
        `/organizations/${encodeURIComponent(organizationId)}/projects?${query}`,
      );

      if (!response.success || !response.data) {
        throw new Error(response.message || "Failed to fetch projects");
      }

      projects.push(...response.data);
      totalPages = response.pagination?.totalPages ?? page;
      page += 1;
    }

    return projects;
  },

  async getProject(
    organizationId: string,
    projectId: string
  ): Promise<Project> {
    const response = await apiClient.get<ApiResponse<Project>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}`
    );

    if (!response.success || !response.data) {
      throw new Error("Failed to fetch project");
    }

    return response.data;
  },

  async createProject(
    organizationId: string,
    input: CreateProjectInput
  ): Promise<Project> {
    const response = await apiClient.post<ApiResponse<Project>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects`,
      input
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to create project");
    }

    dispatchWorkspaceEvent(WORKSPACE_PROJECTS_CHANGED);
    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },

  async updateProject(
    organizationId: string,
    projectId: string,
    input: UpdateProjectInput
  ): Promise<Project> {
    const response = await apiClient.patch<ApiResponse<Project>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}`,
      input
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to update project");
    }

    dispatchWorkspaceEvent(WORKSPACE_PROJECTS_CHANGED);
    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },

  async archiveProject(
    organizationId: string,
    projectId: string
  ): Promise<Project> {
    const response = await apiClient.delete<ApiResponse<Project>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to archive project");
    }

    dispatchWorkspaceEvent(WORKSPACE_PROJECTS_CHANGED);
    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },
};
