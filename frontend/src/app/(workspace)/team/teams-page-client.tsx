"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { useWorkspace } from "@/features/workspace/workspace-context";
import {
  dispatchWorkspaceEvent,
  WORKSPACE_ACTIVITY_CHANGED,
  WORKSPACE_ORGANIZATIONS_CHANGED,
} from "@/lib/events/workspace-events";
import {
  Users,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  UserRound,
  Loader2,
  AlertCircle,
  UsersRound,
  Building2,
} from "lucide-react";
import OrganizationInvitationsPanel from "./organization-invitations-panel";
import TeamMembersDialog from "./team-members-dialog";

type Organization = {
  id: string;
  name: string;
  role: "OWNER" | "ADMIN" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR";
};

type TeamMember = {
  id?: string;
  userId?: string;
  name?: string;
  email?: string;
  role?: string;
};

type Team = {
  id: string;
  name: string;
  description?: string | null;
  members?: TeamMember[];
  memberCount?: number;
  createdAt?: string;
};

type ApiRecord = Record<string, unknown>;

function getRecords(value: unknown): ApiRecord[] {
  if (Array.isArray(value)) return value as ApiRecord[];

  if (!value || typeof value !== "object") return [];

  const obj = value as ApiRecord;

  for (const key of ["data", "organizations", "teams", "results"]) {
    if (Array.isArray(obj[key])) {
      return obj[key] as ApiRecord[];
    }
  }

  if (obj.data && typeof obj.data === "object") {
    return getRecords(obj.data);
  }

  return [];
}

function getObject(value: unknown): ApiRecord | null {
  if (!value || typeof value !== "object") return null;

  const obj = value as ApiRecord;

  if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
    return obj.data as ApiRecord;
  }

  return obj;
}

function normalizeOrganization(value: ApiRecord): Organization {
  return {
    id: String(value.id ?? value.organizationId ?? ""),
    name: String(value.name ?? value.organizationName ?? "Organization"),
    role:
      value.role === "OWNER" ||
      value.role === "ADMIN" ||
      value.role === "PROJECT_MANAGER" ||
      value.role === "AUDITOR"
        ? value.role
        : "MEMBER",
  };
}

function normalizeTeam(value: ApiRecord): Team {
  const members = Array.isArray(value.members) ? value.members : [];
  const count = value._count as ApiRecord | undefined;

  return {
    id: String(value.id ?? value.teamId ?? ""),
    name: String(value.name ?? "Untitled team"),
    description:
      typeof value.description === "string" ? value.description : "",
    members: members as TeamMember[],
    memberCount:
      typeof count?.members === "number"
        ? count.members
        : members.length,
    createdAt:
      typeof value.createdAt === "string" ? value.createdAt : undefined,
  };
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function TeamsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    currentUser,
    activeOrganizationId,
    search: globalSearch,
    setSearch: setGlobalSearch,
    setActiveOrganizationId,
  } = useWorkspace();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const activeOrganization = organizations.find(
    (organization) => organization.id === organizationId,
  );
  const canCreateTeam =
    activeOrganization !== undefined &&
    ["OWNER", "ADMIN"].includes(activeOrganization.role);
  const canManageTeam = (team: Team) =>
    canCreateTeam ||
    team.members?.some(
      (member) =>
        member.userId === currentUser.id && member.role === "LEAD",
    ) === true;

  const [teams, setTeams] = useState<Team[]>([]);
  const [teamsOrganizationId, setTeamsOrganizationId] = useState<string | null>(null);
  const [teamForMembers, setTeamForMembers] = useState<Team | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const visibleTeams = teamsOrganizationId === organizationId ? teams : [];

  // Team modal
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [teamName, setTeamName] = useState("");
  const [teamDescription, setTeamDescription] = useState("");

  // Organization modal
  const [organizationModalOpen, setOrganizationModalOpen] = useState(false);
  const [organizationName, setOrganizationName] = useState("");
  const createOrganizationRequested =
    searchParams.get("createOrganization") === "1";
  const showOrganizationModal =
    organizationModalOpen || createOrganizationRequested;

  const organizationTeamsUrl = organizationId
    ? `/organizations/${organizationId}/teams`
    : "";

  // Load organizations
  const loadOrganizations = useCallback(async () => {
    const response = await apiClient.get("/organizations");

    const records = getRecords(response)
      .map(normalizeOrganization)
      .filter((organization) => organization.id);

    setOrganizations(records);

    return records;
  }, []);

  // Load teams for selected organization
  const loadTeams = useCallback(async () => {
    if (!organizationTeamsUrl) {
      return;
    }

    const response = await apiClient.get(organizationTeamsUrl);

    const records = getRecords(response)
      .map(normalizeTeam)
      .filter((team) => team.id);

    setTeams(records);
    setTeamsOrganizationId(organizationId);
  }, [organizationId, organizationTeamsUrl]);

  // Initial page loading
  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      setLoading(true);
      setError("");

      try {
        const orgs = await loadOrganizations();

        if (cancelled) return;

        if (orgs.length > 0) {
          const selectedId =
            activeOrganizationId &&
            orgs.some((organization) => organization.id === activeOrganizationId)
              ? activeOrganizationId
              : orgs[0].id;
          setOrganizationId(selectedId);
          setActiveOrganizationId(selectedId);
        } else {
          setOrganizationId("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err, "Unable to load organizations."));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, [activeOrganizationId, loadOrganizations, setActiveOrganizationId]);

  // Load teams once per selected organization.
  useEffect(() => {
    if (!organizationId) {
      return;
    }

    let cancelled = false;
    if (!organizationTeamsUrl) return;
    apiClient
      .get(organizationTeamsUrl)
      .then((response) => {
        if (cancelled) return;
        const records = getRecords(response)
          .map(normalizeTeam)
          .filter((team) => team.id);
        setTeams(records);
        setTeamsOrganizationId(organizationId);
        setError("");
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(err, "Failed to load teams."));
          setTeams([]);
          setTeamsOrganizationId(organizationId);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [organizationId, organizationTeamsUrl]);

  // Refresh
  async function handleRefresh() {
    setRefreshing(true);
    setError("");

    try {
      const orgs = await loadOrganizations();

      if (!organizationId && orgs.length > 0) {
        setOrganizationId(orgs[0].id);
        setActiveOrganizationId(orgs[0].id);
      } else if (organizationId) {
        await loadTeams();
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to refresh data."));
    } finally {
      setRefreshing(false);
    }
  }

  // Organization modal
  function openOrganizationModal() {
    setOrganizationName("");
    setError("");
    setOrganizationModalOpen(true);
  }

  function closeOrganizationModal() {
    if (submitting) return;
    setOrganizationModalOpen(false);
    setOrganizationName("");
    if (createOrganizationRequested) router.replace("/team");
  }

  // Create organization
  async function handleCreateOrganization(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    const name = organizationName.trim();

    if (name.length < 2) {
      setError("Organization name must contain at least 2 characters.");
      return;
    }

    if (name.length > 100) {
      setError("Organization name cannot exceed 100 characters.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const response = await apiClient.post("/organizations", { name });

      const created = getObject(response);

      const organization: Organization | null = created
        ? normalizeOrganization(created)
        : null;

      const orgs = await loadOrganizations();

      const newOrganization =
        orgs.find((org) => org.id === organization?.id) ??
        orgs.find((org) => org.name === name) ??
        organization;

      if (!newOrganization?.id) {
        throw new Error(
          "Organization was created, but its ID could not be retrieved."
        );
      }

      setOrganizationId(newOrganization.id);
      setActiveOrganizationId(newOrganization.id);
      setOrganizationModalOpen(false);
      setOrganizationName("");
      setTeams([]);
      if (createOrganizationRequested) router.replace("/team");
      dispatchWorkspaceEvent(WORKSPACE_ORGANIZATIONS_CHANGED);
      dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to create organization."));
    } finally {
      setSubmitting(false);
    }
  }

  // Team modal
  function openCreateTeamModal() {
    setEditingTeam(null);
    setTeamName("");
    setTeamDescription("");
    setError("");
    setTeamModalOpen(true);
  }

  function openEditTeamModal(team: Team) {
    setEditingTeam(team);
    setTeamName(team.name);
    setTeamDescription(team.description ?? "");
    setError("");
    setTeamModalOpen(true);
  }

  function closeTeamModal() {
    if (submitting) return;

    setTeamModalOpen(false);
    setEditingTeam(null);
    setTeamName("");
    setTeamDescription("");
  }

  // Create / update team
  async function handleSubmitTeam(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const trimmedName = teamName.trim();
    const trimmedDescription = teamDescription.trim();

    if (trimmedName.length < 2) {
      setError("Team name must contain at least 2 characters.");
      return;
    }

    if (trimmedName.length > 100) {
      setError("Team name cannot exceed 100 characters.");
      return;
    }

    if (trimmedDescription.length > 2000) {
      setError("Description cannot exceed 2000 characters.");
      return;
    }

    if (!organizationId) {
      setError("Create or select an organization first.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const payload = {
        name: trimmedName,
        description: trimmedDescription || undefined,
      };

      if (editingTeam) {
        await apiClient.patch(
          `${organizationTeamsUrl}/${editingTeam.id}`,
          payload
        );
      } else {
        await apiClient.post(organizationTeamsUrl, payload);
      }
      dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);

      setTeamModalOpen(false);
      setEditingTeam(null);
      setTeamName("");
      setTeamDescription("");

      await loadTeams();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to save team."));
    } finally {
      setSubmitting(false);
    }
  }

  // Delete team
  async function handleDeleteTeam(team: Team) {
    const confirmed = window.confirm(
      `Delete "${team.name}"? This will permanently remove the team.`
    );

    if (!confirmed) return;

    setError("");

    try {
      await apiClient.delete(`${organizationTeamsUrl}/${team.id}`);
      dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);

      setTeams((current) =>
        current.filter((item) => item.id !== team.id)
      );
    } catch (err) {
      setError(getErrorMessage(err, "Failed to delete team."));
    }
  }

  // Derived data
  const filteredTeams = visibleTeams.filter((team) => {
    const queries = globalSearch
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const searchableText = `${team.name} ${team.description ?? ""}`.toLowerCase();

    return queries.every((query) => searchableText.includes(query));
  });

  const totalMembers = visibleTeams.reduce(
    (total, team) => total + (team.memberCount ?? 0),
    0
  );

  // Loading
  if (loading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <Loader2 className="animate-spin text-violet-600" size={28} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-violet-100 p-2.5 text-violet-600">
              <UsersRound size={22} />
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Teams
            </h1>
          </div>

          <p className="mt-2 text-sm text-slate-500">
            Create teams, organize people, and manage team collaboration.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              size={16}
              className={refreshing ? "animate-spin" : ""}
            />
            Refresh
          </button>

          <button
            onClick={openOrganizationModal}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Building2 size={17} />
            Create organization
          </button>

          {canCreateTeam && (
            <button
              onClick={openCreateTeamModal}
              disabled={!organizationId}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-50"
            >
              <Plus size={17} />
              Create team
            </button>
          )}
        </div>
      </div>

      {/* Organization selector */}
      {organizations.length > 0 && (
        <div className="max-w-sm">
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Organization
          </label>

          <select
            value={organizationId}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              setActiveOrganizationId(e.target.value);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
          >
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Error */}
      {error && !teamModalOpen && !showOrganizationModal && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* No organization state */}
      {organizations.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-600">
            <Building2 size={26} />
          </div>

          <h3 className="text-lg font-semibold text-slate-900">
            Create your organization first
          </h3>

          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
            Teams belong to an organization. Create your organization to start
            building teams and organizing collaboration.
          </p>

          <button
            onClick={openOrganizationModal}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
          >
            <Plus size={16} />
            Create organization
          </button>
        </div>
      )}

      {/* Stats */}
      {organizations.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">Total teams</p>
                <Users className="text-violet-600" size={20} />
              </div>

              <p className="mt-3 text-3xl font-bold text-slate-900">
                {teamsOrganizationId === organizationId ? visibleTeams.length : "—"}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">Team members</p>
                <UserRound className="text-blue-600" size={20} />
              </div>

              <p className="mt-3 text-3xl font-bold text-slate-900">
                {teamsOrganizationId === organizationId ? totalMembers : "—"}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">Active organization</p>
                <Building2 className="text-emerald-600" size={20} />
              </div>

              <p className="mt-3 truncate text-lg font-bold text-slate-900">
                {activeOrganization?.name ?? "No organization"}
              </p>
            </div>
          </div>

          {activeOrganization && (
            <OrganizationInvitationsPanel
              key={activeOrganization.id}
              organizationId={activeOrganization.id}
              organizationRole={activeOrganization.role}
            />
          )}

          {/* Search */}
          <div className="relative">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search teams..."
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </div>

          {/* Teams list */}
          {organizationId && teamsOrganizationId !== organizationId ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
              Loading teams...
            </div>
          ) : filteredTeams.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-600">
                <UsersRound size={26} />
              </div>

              <h3 className="text-lg font-semibold text-slate-900">
                {globalSearch ? "No matching teams" : "No teams yet"}
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                {globalSearch
                  ? "Try searching with a different name or description."
                  : "Create your first team to start organizing your workspace."}
              </p>

              {!globalSearch && canCreateTeam && (
                <button
                  onClick={openCreateTeamModal}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
                >
                  <Plus size={16} />
                  Create your first team
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredTeams.map((team) => (
                <div
                  key={team.id}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                      <Users size={22} />
                    </div>

                    {canManageTeam(team) && (
                      <div className="flex gap-1">
                      <button
                        onClick={() => openEditTeamModal(team)}
                        title="Edit team"
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-violet-50 hover:text-violet-600"
                      >
                        <Pencil size={16} />
                      </button>

                      <button
                        onClick={() => handleDeleteTeam(team)}
                        title="Delete team"
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={16} />
                      </button>
                      </div>
                    )}
                  </div>

                  <h3 className="mt-4 text-lg font-semibold text-slate-900">
                    {team.name}
                  </h3>

                  <p className="mt-1 min-h-10 text-sm text-slate-500">
                    {team.description || "No description added."}
                  </p>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <UserRound size={16} />
                      {team.memberCount ?? 0} members
                    </div>

                    <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700">
                      Team
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setTeamForMembers(team)}
                    className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
                  >
                    View and manage members
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Create Organization Modal */}
      {showOrganizationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Create organization
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Create a workspace organization for your teams.
                </p>
              </div>

              <button
                onClick={closeOrganizationModal}
                disabled={submitting}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateOrganization} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Organization name
                </label>

                <input
                  autoFocus
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="e.g. WorkSphere"
                  minLength={2}
                  maxLength={100}
                  required
                  className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeOrganizationModal}
                  disabled={submitting}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 size={16} className="animate-spin" />}
                  {submitting ? "Creating..." : "Create organization"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create/Edit Team Modal */}
      {teamModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {editingTeam ? "Edit team" : "Create team"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {editingTeam
                    ? "Update your team's details."
                    : "Create a new team in your organization."}
                </p>
              </div>

              <button
                onClick={closeTeamModal}
                disabled={submitting}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmitTeam} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Team name
                </label>

                <input
                  autoFocus
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Engineering"
                  minLength={2}
                  maxLength={100}
                  required
                  className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Description
                </label>

                <textarea
                  value={teamDescription}
                  onChange={(e) => setTeamDescription(e.target.value)}
                  placeholder="What does this team work on?"
                  rows={3}
                  maxLength={2000}
                  className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeTeamModal}
                  disabled={submitting}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 size={16} className="animate-spin" />}
                  {submitting
                    ? "Saving..."
                    : editingTeam
                      ? "Save changes"
                      : "Create team"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {teamForMembers && organizationId && activeOrganization && (
        <TeamMembersDialog
          key={`${organizationId}:${teamForMembers.id}`}
          organizationId={organizationId}
          teamId={teamForMembers.id}
          organizationRole={activeOrganization.role}
          currentUserId={currentUser.id}
          onClose={() => setTeamForMembers(null)}
          onChanged={() => void loadTeams()}
        />
      )}
    </div>
  );
}
