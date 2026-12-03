"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  invitationService,
  type CreatedInvitation,
  type Invitation,
  type InvitationRole,
  type InvitationStatus,
} from "@/features/invitations/invitation.service";
import { ApiError } from "@/lib/api/types";
import { Copy, Loader2, MailPlus, RefreshCw, X } from "lucide-react";

type Props = {
  organizationId: string;
  organizationRole: "OWNER" | "ADMIN" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR";
};

const roles: InvitationRole[] = ["MEMBER", "PROJECT_MANAGER", "AUDITOR", "ADMIN"];
const statuses: Array<"ALL" | InvitationStatus> = [
  "ALL",
  "PENDING",
  "ACCEPTED",
  "EXPIRED",
  "REVOKED",
];

function visibleStatus(invitation: Invitation): InvitationStatus {
  if (
    invitation.status === "PENDING" &&
    new Date(invitation.expiresAt).getTime() <= Date.now()
  ) {
    return "EXPIRED";
  }
  return invitation.status;
}

export default function OrganizationInvitationsPanel({
  organizationId,
  organizationRole,
}: Props) {
  const canManage = organizationRole === "OWNER" || organizationRole === "ADMIN";
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InvitationRole>("MEMBER");
  const [filter, setFilter] = useState<(typeof statuses)[number]>("ALL");
  const [createdInvitation, setCreatedInvitation] =
    useState<CreatedInvitation | null>(null);

  const loadInvitations = useCallback(async () => {
    setLoading(true);
    try {
      const result = await invitationService.list(organizationId);
      setInvitations(result.invitations);
      setError("");
    } catch (loadError) {
      setError(
        loadError instanceof ApiError && loadError.status === 403
          ? "You do not have permission to view invitations."
          : loadError instanceof Error
            ? loadError.message
            : "Unable to load invitations.",
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    let cancelled = false;
    invitationService
      .list(organizationId)
      .then((result) => {
        if (!cancelled) {
          setInvitations(result.invitations);
          setError("");
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(
            loadError instanceof ApiError && loadError.status === 403
              ? "You do not have permission to view invitations."
              : loadError instanceof Error
                ? loadError.message
                : "Unable to load invitations.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  const selectedRole =
    organizationRole !== "OWNER" && role === "ADMIN" ? "MEMBER" : role;

  const filteredInvitations = useMemo(
    () =>
      invitations.filter(
        (invitation) =>
          filter === "ALL" || visibleStatus(invitation) === filter,
      ),
    [filter, invitations],
  );

  async function createInvitation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setError("");
    setNotice("");
    setCreatedInvitation(null);
    try {
      const result = await invitationService.create(
        organizationId,
        email.trim(),
        selectedRole,
      );
      setCreatedInvitation(result);
      setEmail("");
      setNotice(
        result.emailDelivery === "sent"
          ? "Invitation created and email sent."
          : result.emailDelivery === "disabled"
            ? "Invitation created. Email delivery is not configured; share the secure invitation link below."
            : "Invitation created, but email delivery failed. Share the secure invitation link below.",
      );
      await loadInvitations();
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Unable to create invitation.",
      );
    } finally {
      setWorking(false);
    }
  }

  async function revoke(invitation: Invitation) {
    setWorking(true);
    setError("");
    setNotice("");
    try {
      await invitationService.revoke(organizationId, invitation.id);
      setNotice(`Invitation for ${invitation.invitedEmail} revoked.`);
      await loadInvitations();
    } catch (revokeError) {
      setError(
        revokeError instanceof Error
          ? revokeError.message
          : "Unable to revoke invitation.",
      );
    } finally {
      setWorking(false);
    }
  }

  async function resend(invitation: Invitation) {
    setWorking(true);
    setError("");
    setNotice("");
    setCreatedInvitation(null);
    try {
      const result = await invitationService.resend(organizationId, invitation);
      setCreatedInvitation(result);
      setNotice(
        result.emailDelivery === "sent"
          ? "A replacement invitation was created and emailed."
          : result.emailDelivery === "disabled"
            ? "A replacement invitation was created. Email delivery is not configured; share the secure invitation link below."
            : "A replacement invitation was created, but email delivery failed. Share the secure invitation link below.",
      );
      await loadInvitations();
    } catch (resendError) {
      setError(
        resendError instanceof Error
          ? resendError.message
          : "Unable to resend invitation.",
      );
      await loadInvitations();
    } finally {
      setWorking(false);
    }
  }

  const acceptanceLink = createdInvitation
    ? `${window.location.origin}/invitations/accept?token=${encodeURIComponent(createdInvitation.token)}`
    : "";

  async function copyInvitationLink() {
    try {
      await navigator.clipboard.writeText(acceptanceLink);
      setNotice("Invitation link copied.");
    } catch {
      setError("Unable to copy the invitation link. Copy it from the address below.");
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Organization invitations
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Invite people and track their membership status.
          </p>
        </div>
        <button
          type="button"
              onClick={() => {
                setLoading(true);
                void loadInvitations();
              }}
          disabled={loading || working}
          aria-label="Refresh invitations"
          className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {canManage ? (
        <form
          onSubmit={createInvitation}
          className="grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-[minmax(0,1fr)_180px_auto]"
        >
          <label className="text-sm font-medium text-slate-700">
            Email address
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500"
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Organization role
            <select
              value={selectedRole}
              onChange={(event) => setRole(event.target.value as InvitationRole)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500"
            >
              {roles
                .filter((item) => item !== "ADMIN" || organizationRole === "OWNER")
                .map((item) => (
                  <option key={item} value={item}>
                    {item.replace(/_/g, " ")}
                  </option>
                ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={working || loading}
            className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
          >
            {working ? <Loader2 size={16} className="animate-spin" /> : <MailPlus size={16} />}
            Send invite
          </button>
        </form>
      ) : (
        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
          Only organization owners and administrators can manage invitations.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {notice}
        </p>
      )}

      {createdInvitation && (
        <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
          <p className="text-sm font-semibold text-violet-900">Invitation link</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              readOnly
              aria-label="Invitation acceptance link"
              value={acceptanceLink}
              className="min-w-0 flex-1 rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs text-slate-700"
            />
            <button
              type="button"
              onClick={() => void copyInvitationLink()}
              className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100"
            >
              <Copy size={14} /> Copy
            </button>
            <button
              type="button"
              aria-label="Dismiss invitation link"
              onClick={() => setCreatedInvitation(null)}
              className="rounded-lg p-2 text-violet-700 hover:bg-violet-100"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="text-sm text-slate-500">
          Filter
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as (typeof statuses)[number])}
            className="ml-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status === "ALL" ? "All statuses" : status}
              </option>
            ))}
          </select>
        </label>
        <span className="text-xs text-slate-400">
          {filteredInvitations.length} invitation{filteredInvitations.length === 1 ? "" : "s"}
        </span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
          <Loader2 size={17} className="animate-spin" /> Loading invitations...
        </div>
      ) : filteredInvitations.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
          No invitations match this status.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-slate-400">
              <tr>
                <th className="border-b border-slate-100 px-3 py-2 font-medium">Email</th>
                <th className="border-b border-slate-100 px-3 py-2 font-medium">Role</th>
                <th className="border-b border-slate-100 px-3 py-2 font-medium">Status</th>
                <th className="border-b border-slate-100 px-3 py-2 font-medium">Expires</th>
                {canManage && <th className="border-b border-slate-100 px-3 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvitations.map((invitation) => {
                const status = visibleStatus(invitation);
                return (
                  <tr key={invitation.id}>
                    <td className="px-3 py-3 font-medium text-slate-800">{invitation.invitedEmail}</td>
                    <td className="px-3 py-3 text-slate-600">{invitation.role.replace(/_/g, " ")}</td>
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{status}</span>
                    </td>
                    <td className="px-3 py-3 text-slate-500">{new Date(invitation.expiresAt).toLocaleDateString()}</td>
                    {canManage && (
                      <td className="px-3 py-3 text-right">
                        {status === "PENDING" && (
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              disabled={working}
                              onClick={() => void resend(invitation)}
                              className="text-xs font-semibold text-violet-700 hover:text-violet-900 disabled:opacity-50"
                            >
                              Resend
                            </button>
                            <button
                              type="button"
                              disabled={working}
                              onClick={() => void revoke(invitation)}
                              className="text-xs font-semibold text-red-600 hover:text-red-800 disabled:opacity-50"
                            >
                              Revoke
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
