import { apiClient } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import {
  dispatchWorkspaceEvent,
  WORKSPACE_ACTIVITY_CHANGED,
} from "@/lib/events/workspace-events";

export interface TaskComment {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  author: { id: string; name: string | null; email: string };
}

export interface TaskAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedById: string;
  createdAt: string;
}

function taskPath(organizationId: string, projectId: string, taskId: string) {
  return `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`;
}

export const taskInteractionsService = {
  async listComments(
    organizationId: string,
    projectId: string,
    taskId: string,
  ): Promise<TaskComment[]> {
    const response = await apiClient.get<ApiResponse<TaskComment[]>>(
      `${taskPath(organizationId, projectId, taskId)}/comments`,
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch comments");
    }

    return response.data;
  },

  async createComment(
    organizationId: string,
    projectId: string,
    taskId: string,
    content: string,
  ): Promise<TaskComment> {
    const response = await apiClient.post<ApiResponse<TaskComment>>(
      `${taskPath(organizationId, projectId, taskId)}/comments`,
      { content },
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to add comment");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },

  async listAttachments(
    organizationId: string,
    projectId: string,
    taskId: string,
  ): Promise<TaskAttachment[]> {
    const response = await apiClient.get<ApiResponse<TaskAttachment[]>>(
      `${taskPath(organizationId, projectId, taskId)}/attachments`,
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch attachments");
    }

    return response.data;
  },

  async uploadAttachment(
    organizationId: string,
    projectId: string,
    taskId: string,
    file: File,
    onProgress?: (percent: number | null) => void,
  ): Promise<TaskAttachment> {
    const response = await apiClient.upload<ApiResponse<TaskAttachment>>(
      `${taskPath(organizationId, projectId, taskId)}/attachments`,
      file,
      onProgress,
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to upload attachment");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },

  async downloadAttachment(
    organizationId: string,
    projectId: string,
    taskId: string,
    attachmentId: string,
  ): Promise<Blob> {
    return apiClient.download(
      `${taskPath(organizationId, projectId, taskId)}/attachments/${encodeURIComponent(attachmentId)}`,
    );
  },

  async deleteAttachment(
    organizationId: string,
    projectId: string,
    taskId: string,
    attachmentId: string,
  ): Promise<void> {
    await apiClient.delete<void>(
      `${taskPath(organizationId, projectId, taskId)}/attachments/${encodeURIComponent(attachmentId)}`,
    );
    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
  },
};
