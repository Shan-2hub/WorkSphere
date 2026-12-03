"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { X, Loader2, UserPlus, UserMinus } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import {
  organizationMemberService,
  type OrganizationMember,
} from "@/features/organizations/member.service";
import { dispatchWorkspaceEvent, WORKSPACE_ACTIVITY_CHANGED } from "@/lib/events/workspace-events";

type TeamRole = "LEAD" | "MEMBER";
type TeamMember = {
  userId: string;
  role: TeamRole;
  user: { id: string; name: string | null; email: string };
};
type TeamDetails = {
  id: string;
  name: string;
  members: TeamMember[];
};

type Props = {
  organizationId: string;
  teamId: string;
  organizationRole: string;
  currentUserId: string;
  onClose: () => void;
  onChanged: () => void;
};

function roleCanManage(role: string) {
  return role === "OWNER" || role === "ADMIN";
}

function memberActionError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "LAST_TEAM_LEAD") {
    return "A team must keep at least one lead. Promote another member to lead before removing this one.";
  }
  return message || "Unable to update team membership.";
}

export default function TeamMembersDialog({
  organizationId,
  teamId,
  organizationRole,
  currentUserId,
  onClose,
  onChanged,
}: Props) {
  const [team, setTeam] = useState<TeamDetails | null>(null);
  const [organizationMembers, setOrganizationMembers] = useState<OrganizationMember[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState<TeamRole>("MEMBER");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [teamResponse, members] = await Promise.all([
        apiClient.get<ApiResponse<TeamDetails>>(
          `/organizations/${encodeURIComponent(organizationId)}/teams/${encodeURIComponent(teamId)}`,
        ),
        organizationMemberService.list(organizationId),
      ]);
      if (!teamResponse.success || !teamResponse.data) {
        throw new Error(teamResponse.message || "Failed to fetch team members");
      }
      setTeam(teamResponse.data);
      setOrganizationMembers(members);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load team members.");
    } finally {
      setLoading(false);
    }
  }, [organizationId, teamId]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiClient.get<ApiResponse<TeamDetails>>(
        `/organizations/${encodeURIComponent(organizationId)}/teams/${encodeURIComponent(teamId)}`,
      ),
      organizationMemberService.list(organizationId),
    ])
      .then(([teamResponse, members]) => {
        if (cancelled) return;
        if (!teamResponse.success || !teamResponse.data) {
          throw new Error(teamResponse.message || "Failed to fetch team members");
        }
        setTeam(teamResponse.data);
        setOrganizationMembers(members);
        setError("");
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load team members.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [organizationId, teamId]);

  const canManage =
    roleCanManage(organizationRole) ||
    team?.members.some(
      (member) => member.userId === currentUserId && member.role === "LEAD",
    ) === true;
  const teamMemberIds = useMemo(
    () => new Set(team?.members.map((member) => member.userId) ?? []),
    [team],
  );
  const teamLeadCount =
    team?.members.filter((member) => member.role === "LEAD").length ?? 0;
  const availableMembers = organizationMembers.filter(
    (member) => !teamMemberIds.has(member.id),
  );

  async function addMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUserId) return;
    setWorking(true);
    setError("");
    try {
      const response = await apiClient.post<ApiResponse<TeamMember>>(
        `/organizations/${encodeURIComponent(organizationId)}/teams/${encodeURIComponent(teamId)}/members`,
        { userId: selectedUserId, role: selectedRole },
      );
      if (!response.success) {
        throw new Error(response.message || "Failed to add team member");
      }
      dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
      setSelectedUserId("");
      await load();
      onChanged();
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : "Unable to add this member.");
    } finally {
      setWorking(false);
    }
  }

  async function removeMember(member: TeamMember) {
    setWorking(true);
    setError("");
    try {
      await apiClient.delete<ApiResponse<unknown>>(
        `/organizations/${encodeURIComponent(organizationId)}/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(member.userId)}`,
      );
      dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
      await load();
      onChanged();
    } catch (removeError) {
      setError(memberActionError(removeError));
    } finally {
      setWorking(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !working) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-members-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="team-members-title" className="text-lg font-semibold text-slate-900">
              {team?.name ?? "Team"} members
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Names, email addresses, and team roles for this organization team.
            </p>
          </div>
          <button type="button" aria-label="Close team members" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>

        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {loading ? (
          <div className="flex justify-center py-10"><Loader2 size={20} className="animate-spin text-violet-600" /></div>
        ) : (
          <>
            {!team?.members.length ? (
              <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
                This team has no members yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {team.members.map((member) => (
                  <li key={member.userId} className="flex items-center gap-3 py-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-sm font-semibold text-violet-700">
                      {(member.user.name || member.user.email).slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">{member.user.name || "Unnamed member"}</p>
                      <p className="truncate text-xs text-slate-500">{member.user.email}</p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{member.role}</span>
                    {canManage && (
                      <button
                        type="button"
                        disabled={working || (member.role === "LEAD" && teamLeadCount <= 1)}
                        onClick={() => void removeMember(member)}
                        aria-label={`Remove ${member.user.name || member.user.email}`}
                        title={
                          member.role === "LEAD" && teamLeadCount <= 1
                            ? "Promote another member to lead before removing this one."
                            : "Remove team member"
                        }
                        className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        <UserMinus size={16} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {teamLeadCount <= 1 && teamLeadCount > 0 && (
              <p className="mt-2 text-xs text-slate-500">
                Keep at least one team lead. Promote another member before removing the current lead.
              </p>
            )}

            {canManage ? (
              <form onSubmit={addMember} className="mt-5 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-[1fr_150px_auto]">
                <label className="text-sm font-medium text-slate-700">
                  Add organization member
                  <select
                    required
                    value={selectedUserId}
                    onChange={(event) => setSelectedUserId(event.target.value)}
                    disabled={availableMembers.length === 0}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select a member</option>
                    {availableMembers.map((member) => (
                      <option key={member.id} value={member.id}>{member.name} ({member.email})</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Team role
                  <select value={selectedRole} onChange={(event) => setSelectedRole(event.target.value as TeamRole)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                    <option value="MEMBER">Member</option>
                    <option value="LEAD">Lead</option>
                  </select>
                </label>
                <button type="submit" disabled={working || !selectedUserId} className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
                  {working ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />} Add
                </button>
                {availableMembers.length === 0 && (
                  <p className="text-xs text-slate-500 sm:col-span-3">All organization members are already on this team.</p>
                )}
              </form>
            ) : (
              <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
                Only organization owners, administrators, and team leads can manage membership.
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
