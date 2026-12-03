"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";
import { ApiError, type ApiResponse } from "@/lib/api/types";
import { invitationService } from "@/features/invitations/invitation.service";

export default function AcceptInvitationForm({ token }: { token: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [requiresSignIn, setRequiresSignIn] = useState(false);
  const [requiresAccountSwitch, setRequiresAccountSwitch] = useState(false);

  const invitationPath = token
    ? `/invitations/accept?token=${encodeURIComponent(token)}`
    : "/invitations/accept";
  const loginHref = `/login?next=${encodeURIComponent(invitationPath)}`;
  const registerHref = `/register?next=${encodeURIComponent(invitationPath)}`;

  async function handleAccept() {
    setLoading(true);
    setError("");
    setRequiresSignIn(false);
    setRequiresAccountSwitch(false);

    try {
      const response = await apiClient.post<ApiResponse<unknown>>(
        API_ENDPOINTS.invitations.accept,
        { token },
      );

      if (!response.success) {
        throw new Error(response.message || "Unable to accept this invitation.");
      }

      invitationService.notifyAccepted();
      setAccepted(true);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        setRequiresSignIn(true);
      }
      if (
        requestError instanceof ApiError &&
        requestError.status === 403 &&
        requestError.message === "Invitation email does not match your account"
      ) {
        setRequiresAccountSwitch(true);
      }

      const message =
        requestError instanceof Error
          ? requestError.message
          : "Unable to accept this invitation.";
      setError(
        message === "Invitation is not pending"
          ? "This invitation has already been accepted or revoked."
          : message === "Invitation not found"
            ? "This invitation link is invalid. Ask the organization administrator for a new one."
            : message,
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <section className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
          WorkSphere
        </p>
        <h1 className="mt-3 text-2xl font-bold text-gray-900">
          {accepted ? "Invitation accepted" : "Accept your invitation"}
        </h1>

        {accepted ? (
          <div className="mt-5">
            <p className="text-sm leading-6 text-gray-600">
              You now have access to the organization. Continue to your
              workspace to get started.
            </p>
            <button
              type="button"
              onClick={() => {
                router.push("/dashboard");
                router.refresh();
              }}
              className="mt-6 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Go to workspace
            </button>
          </div>
        ) : (
          <>
            <p className="mt-3 text-sm leading-6 text-gray-600">
              Sign in or create an account using the email address that received
              this invitation, then accept it to join the organization.
            </p>

            {error && (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            {requiresSignIn && (
              <div className="mt-4 flex flex-wrap gap-4 text-sm">
                <Link
                  href={loginHref}
                  className="font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Sign in
                </Link>
                <Link
                  href={registerHref}
                  className="font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Create account
                </Link>
              </div>
            )}

            {requiresAccountSwitch && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p>
                  This invitation belongs to a different email account. Sign in
                  with the address that received the invitation, then try again.
                </p>
                <Link
                  href={loginHref}
                  className="mt-2 inline-block font-semibold text-indigo-700 hover:text-indigo-800"
                >
                  Switch account
                </Link>
              </div>
            )}

            {!token ? (
              <p role="alert" className="mt-5 text-sm text-red-700">
                This invitation link is missing its token. Ask the organization
                administrator to send a new invitation.
              </p>
            ) : (
              <button
                type="button"
                onClick={handleAccept}
                disabled={loading}
                className="mt-6 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Accepting invitation..." : "Accept invitation"}
              </button>
            )}
          </>
        )}
      </section>
    </main>
  );
}
