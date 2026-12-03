
"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import { authService } from "@/features/auth/auth.service";
import { tokenStorage } from "@/lib/auth/token-storage";
import { API_BASE_URL } from "@/lib/api/client";
import type { AuthUser } from "@/lib/api/types";
import {
  dispatchWorkspaceEvent,
  WORKSPACE_ACTIVITY_CHANGED,
  WORKSPACE_PROJECTS_CHANGED,
  WORKSPACE_TASKS_CHANGED,
} from "@/lib/events/workspace-events";
import {
  WorkspaceProvider,
  useWorkspace,
} from "@/features/workspace/workspace-context";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let mounted = true;

    async function verifySession() {
      const accessToken = tokenStorage.getAccessToken();

      if (!accessToken) {
        if (mounted) router.replace("/login");
        return;
      }

      try {
        const user = await authService.getCurrentUser();
        if (mounted) setCurrentUser(user);
      } catch {
        tokenStorage.clearTokens();
        if (mounted) router.replace("/login");
      } finally {
        if (mounted) setCheckingAuth(false);
      }
    }

    verifySession();

    return () => {
      mounted = false;
    };
  }, [router]);

  if (checkingAuth || !currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="text-sm text-slate-500">
            Verifying your session...
          </p>
        </div>
      </div>
    );
  }

  return (
    <WorkspaceProvider currentUser={currentUser}>
      <WorkspaceShell
        mobileMenu={mobileMenu}
        setMobileMenu={setMobileMenu}
      >
        {children}
      </WorkspaceShell>
    </WorkspaceProvider>
  );
}

function WorkspaceShell({
  children,
  mobileMenu,
  setMobileMenu,
}: {
  children: React.ReactNode;
  mobileMenu: boolean;
  setMobileMenu: (value: boolean) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    activeNav,
    setActiveNav,
    search,
    setSearch,
    activeOrganizationId,
  } = useWorkspace();

  useEffect(() => {
    const organizationId = activeOrganizationId ?? "";
    if (!organizationId) return;

    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retryDelay = 1_000;

    const waitBeforeReconnect = () =>
      new Promise<void>((resolve) => {
        const handleAbort = () => {
          if (retryTimer) {
            clearTimeout(retryTimer);
          }
          resolve();
        };
        retryTimer = setTimeout(() => {
          controller.signal.removeEventListener("abort", handleAbort);
          resolve();
        }, retryDelay);
        controller.signal.addEventListener("abort", handleAbort, {
          once: true,
        });
        retryDelay = Math.min(retryDelay * 2, 30_000);
      });

    function refreshWorkspace() {
      dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
      dispatchWorkspaceEvent(WORKSPACE_PROJECTS_CHANGED);
      dispatchWorkspaceEvent(WORKSPACE_TASKS_CHANGED);
    }

    async function connectToActivityStream() {
      while (!controller.signal.aborted) {
        const accessToken = tokenStorage.getAccessToken();
        if (!accessToken) {
          router.replace("/login");
          return;
        }

        try {
          const response = await fetch(
            `${API_BASE_URL}/organizations/${encodeURIComponent(String(organizationId))}/activity/events`,
            {
              headers: {
                Accept: "text/event-stream",
                Authorization: `Bearer ${accessToken}`,
              },
              signal: controller.signal,
            },
          );

          if (response.status === 401) {
            try {
              await authService.getCurrentUser();
              continue;
            } catch {
              router.replace("/login");
              return;
            }
          }

          if (response.status === 403) {
            console.error(
              "Access to the active organization's activity stream was denied",
            );
            return;
          }

          if (!response.ok || !response.body) {
            throw new Error(
              `Activity stream returned HTTP ${response.status}`,
            );
          }

          retryDelay = 1_000;
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          try {
            while (!controller.signal.aborted) {
              const { done, value } = await reader.read();
              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              buffer = buffer.replace(/\r\n/g, "\n");

              let boundary = buffer.indexOf("\n\n");
              while (boundary !== -1) {
                const frame = buffer.slice(0, boundary);
                buffer = buffer.slice(boundary + 2);
                const eventName = frame
                  .split("\n")
                  .find((line) => line.startsWith("event:"))
                  ?.slice(6)
                  .trim();

                if (eventName === "ready") {
                  refreshWorkspace();
                } else if (eventName === "workspace.activity") {
                  let activity: { entityType?: string };
                  try {
                    const data = frame
                      .split("\n")
                      .filter((line) => line.startsWith("data:"))
                      .map((line) => line.slice(5).trim())
                      .join("\n");
                    activity = JSON.parse(data) as { entityType?: string };
                  } catch {
                    console.error(
                      "Ignoring malformed realtime activity event",
                    );
                    boundary = buffer.indexOf("\n\n");
                    continue;
                  }

                  dispatchWorkspaceEvent(WORKSPACE_ACTIVITY_CHANGED);
                  if (activity.entityType?.toUpperCase() === "PROJECT") {
                    dispatchWorkspaceEvent(WORKSPACE_PROJECTS_CHANGED);
                  } else if (
                    activity.entityType?.toUpperCase() === "TASK"
                  ) {
                    dispatchWorkspaceEvent(WORKSPACE_TASKS_CHANGED);
                  }
                }

                boundary = buffer.indexOf("\n\n");
              }
            }
          } finally {
            reader.releaseLock();
          }

          if (!controller.signal.aborted) await waitBeforeReconnect();
        } catch (error) {
          if (controller.signal.aborted) return;
          console.error(
            "Activity stream connection failed:",
            error instanceof Error ? error.message : "UnknownError",
          );
          await waitBeforeReconnect();
        }
      }
    }

    void connectToActivityStream();

    return () => {
      controller.abort();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [activeOrganizationId, router]);

  useEffect(() => {
    const routeTitles: Record<string, string> = {
      "/dashboard": "Overview",
      "/projects": "Projects",
      "/tasks": "My Tasks",
      "/team": "Team",
      "/activity": "Activity",
      "/settings": "Settings",
      "/account": "Account Settings",
      "/platform": "Platform Admin",
    };

    if (pathname.startsWith("/projects/")) {
      setActiveNav("Projects");
      return;
    }

    setActiveNav(routeTitles[pathname] || "Overview");
  }, [pathname, setActiveNav]);

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar
        activeNav={activeNav}
        setActiveNav={setActiveNav}
        mobileMenu={mobileMenu}
        setMobileMenu={setMobileMenu}
      />

      <div className="min-h-screen lg:pl-[250px]">
        <Header
          activeNav={activeNav}
          search={search}
          setSearch={setSearch}
          setMobileMenu={setMobileMenu}
        />

        <main className="min-h-[calc(100vh-76px)] p-5 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
