import { apiClient } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import {
  dispatchWorkspaceEvent,
  WORKSPACE_ACTIVITY_CHANGED,
  WORKSPACE_ORGANIZATIONS_CHANGED,
} from "@/lib/events/workspace-events";

export type InvitationRole =
  | "ADMIN"
  | "PROJECT_MANAGER"
  | "MEMBER"
  | "AUDITOR";
export type InvitationStatus = "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED";

export interface Invitation {
  id: string;
  invitedEmail: string;
  role: InvitationRole;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  invitedBy?: { id: string; name: string | null; email: string };
  invitedUser?: { id: string; name: string | null; email: string } | null;
}

export interface InvitationList {
  invitations: Invitation[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreatedInvitation extends Invitation {
  token: string;
  emailDelivery: "disabled" | "sent" | "failed";
}

export const invitationService = {
  async list(organizationId: string): Promise<InvitationList> {
    const invitations: Invitation[] = [];
    let page = 1;
    let totalPages = 1;
    let pagination: InvitationList["pagination"] = {
      page: 1,
      limit: 100,
      total: 0,
      totalPages: 0,
    };

    while (page <= totalPages) {
      const response = await apiClient.get<ApiResponse<InvitationList>>(
        `/organizations/${encodeURIComponent(organizationId)}/invitations?page=${page}&limit=100`,
      );
      if (!response.success || !response.data) {
        throw new Error(response.message || "Failed to fetch invitations");
      }

      invitations.push(...response.data.invitations);
      pagination = response.data.pagination;
      totalPages = pagination.totalPages;
      page += 1;
    }

    return { invitations, pagination };
  },

  async create(
    organizationId: string,
    email: string,
    role: InvitationRole,
  ): Promise<CreatedInvitation> {
    const response = await apiClient.post<ApiResponse<CreatedInvitation>>(
      `/organizations/${encodeURIComponent(organizationId)}/invitations`,
      { email, role },
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to send invitation");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    return response.data;
  },

  async revoke(organizationId: string, invitationId: string): Promise<void> {
    const response = await apiClient.delete<ApiResponse<Invitation>>(
      `/organizations/${encodeURIComponent(organizationId)}/invitations/${encodeURIComponent(invitationId)}`,
    );

    if (!response.success) {
      throw new Error(response.message || "Failed to revoke invitation");
    }

    dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
  },

  async resend(
    organizationId: string,
    invitation: Invitation,
  ): Promise<CreatedInvitation> {
    await this.revoke(organizationId, invitation.id);

    try {
      return await this.create(
        organizationId,
        invitation.invitedEmail,
        invitation.role,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown invitation error";
      throw new Error(
        `The old invitation was revoked, but a replacement could not be created: ${message}`,
      );
    }
  },

  notifyAccepted(): void {
    dispatchWorkspaceEvent(WORKSPACE_ORGANIZATIONS_CHANGED);
  },
};
