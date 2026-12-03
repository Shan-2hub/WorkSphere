import { apiClient } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import {
  dispatchWorkspaceEvent,
  WORKSPACE_ACTIVITY_CHANGED,
  WORKSPACE_TASKS_CHANGED,
} from "@/lib/events/workspace-events";

export type TaskStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "COMPLETED";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export interface Task {
  id: string;
  organizationId: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate: string | null;
  parentTaskId?: string | null;
  milestoneId?: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  priority?: TaskPriority;
  assigneeId?: string;
  dueDate?: string;
  milestoneId?: string | null;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: string | null;
  dueDate?: string | null;
  milestoneId?: string | null;
  expectedVersion: number;
}

export interface ListTasksOptions {
  page?: number;
  limit?: number;
}

export const taskService = {
  async getTasks(
    organizationId: string,
    projectId: string,
    options: ListTasksOptions = {},
  ): Promise<Task[]> {
    const query = new URLSearchParams();
    if (options.page !== undefined) query.set("page", String(options.page));
    if (options.limit !== undefined) query.set("limit", String(options.limit));
    const serializedQuery = query.toString();
    const queryString = serializedQuery ? `?${serializedQuery}` : "";

    const response = await apiClient.get<ApiResponse<Task[]>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks${queryString}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch tasks");
    }

    return response.data;
  },

  async getTask(
    organizationId: string,
    projectId: string,
    taskId: string
  ): Promise<Task> {
    const response = await apiClient.get<ApiResponse<Task>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch task");
    }

    return response.data;
  },

  async createTask(
    organizationId: string,
    projectId: string,
    input: CreateTaskInput
  ): Promise<Task> {
    const response = await apiClient.post<ApiResponse<Task>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks`,
      input
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to create task");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    dispatchWorkspaceEvent(WORKSPACE_TASKS_CHANGED);
    return response.data;
  },

  async updateTask(
    organizationId: string,
    projectId: string,
    taskId: string,
    input: UpdateTaskInput
  ): Promise<Task> {
    const response = await apiClient.patch<ApiResponse<Task>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
      input
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to update task");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    dispatchWorkspaceEvent(WORKSPACE_TASKS_CHANGED);
    return response.data;
  },

  async getAllTasks(
    organizationId: string,
    projectId: string,
  ): Promise<Task[]> {
    const tasks: Task[] = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
      const query = new URLSearchParams({ page: String(page), limit: "100" });
      const response = await apiClient.get<ApiResponse<Task[]>>(
        `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks?${query}`,
      );

      if (!response.success || !response.data) {
        throw new Error(response.message || "Failed to fetch tasks");
      }

      tasks.push(...response.data);
      totalPages = response.pagination?.totalPages ?? page;
      page += 1;
    }

    return tasks;
  },

  async createSubtask(
    organizationId: string,
    projectId: string,
    taskId: string,
    input: CreateTaskInput,
  ): Promise<Task> {
    const response = await apiClient.post<ApiResponse<Task>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/subtasks`,
      input,
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to create subtask");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    dispatchWorkspaceEvent(WORKSPACE_TASKS_CHANGED);
    return response.data;
  },

  async getSubtasks(
    organizationId: string,
    projectId: string,
    taskId: string,
  ): Promise<Task[]> {
    const response = await apiClient.get<ApiResponse<Task[]>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/subtasks`,
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch subtasks");
    }

    return response.data;
  },
};