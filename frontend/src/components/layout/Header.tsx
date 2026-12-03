"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  Bell,
  Plus,
  Menu,
  X,
  FolderKanban,
  Building2,
  CheckSquare,
  RefreshCw,
  Check,
} from "lucide-react";
import { useWorkspace } from "@/features/workspace/workspace-context";
import {
  activityService,
  type ActivityRecord,
} from "@/features/activity/activity.service";
import { WORKSPACE_ACTIVITY_CHANGED } from "@/lib/events/workspace-events";

type HeaderProps = {
  activeNav: string;
  search: string;
  setSearch: (value: string) => void;
  setMobileMenu: (value: boolean) => void;
};

export default function Header({
  activeNav,
  search,
  setSearch,
  setMobileMenu,
}: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { activeOrganization, activeOrganizationId } = useWorkspace();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [recentActivity, setRecentActivity] = useState<ActivityRecord[]>([]);
  const [activityOrganizationId, setActivityOrganizationId] = useState<
    string | null
  >(null);
  const [readActivityIds, setReadActivityIds] = useState<Set<string>>(new Set());
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!activeOrganizationId) return;

    let cancelled = false;
    const organizationId = activeOrganizationId;
    const storageKey = `worksphere:read-activities:${organizationId}`;
    const legacyStorageKey = `worksphere:last-seen-activity:${organizationId}`;

    async function loadActivity() {
      setNotificationsLoading(true);
      setNotificationsError(null);

      try {
        const records = await activityService.getOrganizationActivity(
          organizationId,
          5,
        );

        if (!cancelled) {
          setRecentActivity(records);
          setActivityOrganizationId(organizationId);
          try {
            const storedReadIds = JSON.parse(
              window.localStorage.getItem(storageKey) || "[]",
            );
            const readIds = Array.isArray(storedReadIds)
              ? storedReadIds.filter((id): id is string => typeof id === "string")
              : [];
            const legacySeenId = window.localStorage.getItem(legacyStorageKey);
            if (readIds.length === 0 && legacySeenId) {
              const legacyIndex = records.findIndex(
                (activity) => activity.id === legacySeenId,
              );
              if (legacyIndex >= 0) {
                readIds.push(...records.slice(legacyIndex).map((activity) => activity.id));
              }
            }
            setReadActivityIds(new Set(readIds));
          } catch {
            setReadActivityIds(new Set());
          }
        }
      } catch (error) {
        if (!cancelled) {
          setRecentActivity([]);
          setActivityOrganizationId(organizationId);
          setNotificationsError(
            error instanceof Error
              ? error.message
              : "Unable to load activity notifications.",
          );
        }
      } finally {
        if (!cancelled) setNotificationsLoading(false);
      }
    }

    void loadActivity();
    window.addEventListener(WORKSPACE_ACTIVITY_CHANGED, loadActivity);

    return () => {
      cancelled = true;
      window.removeEventListener(WORKSPACE_ACTIVITY_CHANGED, loadActivity);
    };
  }, [activeOrganizationId]);

  useEffect(() => {
    function handleSearchShortcut(event: KeyboardEvent) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, []);

  const visibleActivity =
    activityOrganizationId === activeOrganizationId ? recentActivity : [];
  const unreadCount = visibleActivity.filter(
    (activity) => !readActivityIds.has(activity.id),
  ).length;
  const isNotificationsLoading =
    activeOrganizationId !== null &&
    (activityOrganizationId !== activeOrganizationId || notificationsLoading);

  const canManageProjects =
    activeOrganization !== null &&
    ["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(activeOrganization.role);
  const canCreateTasks =
    activeOrganization !== null && activeOrganization.role !== "AUDITOR";
  const createOptions = [
    {
      title: "Project",
      description: !activeOrganization
        ? "Create an organization before adding a project."
        : canManageProjects
          ? "Create a project in this workspace."
          : "Project creation is restricted for your role.",
      href: "/projects?create=1",
      icon: FolderKanban,
      disabled: !canManageProjects,
    },
    {
      title: "Organization",
      description: "Create a new organization.",
      href: "/team?createOrganization=1",
      icon: Building2,
      disabled: false,
    },
    {
      title: "Task",
      description: !activeOrganization
        ? "Create an organization before adding a task."
        : canCreateTasks
          ? "Add a task to one of your projects."
          : "Auditors have read-only access.",
      href: "/tasks?create=1",
      icon: CheckSquare,
      disabled: !canCreateTasks,
    },
  ];

  function toggleNotifications() {
    setShowNotifications((isOpen) => !isOpen);
    setShowCreateModal(false);
  }

  function markActivityRead(activityId: string) {
    if (!activeOrganizationId) return;
    const updated = new Set(readActivityIds);
    updated.add(activityId);
    setReadActivityIds(updated);
    window.localStorage.setItem(
      `worksphere:read-activities:${activeOrganizationId}`,
      JSON.stringify([...updated]),
    );
  }

  function markAllActivityRead() {
    if (!activeOrganizationId) return;
    const updated = new Set([
      ...readActivityIds,
      ...visibleActivity.map((activity) => activity.id),
    ]);
    setReadActivityIds(updated);
    window.localStorage.setItem(
      `worksphere:read-activities:${activeOrganizationId}`,
      JSON.stringify([...updated]),
    );
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur md:px-8">
        <div className="flex items-center gap-3">
          <button
            className="lg:hidden"
            onClick={() => setMobileMenu(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>

          <div>
            <p className="text-sm font-semibold">{activeNav}</p>
            <p className="hidden text-xs text-slate-400 sm:block">
              Workspace / {activeNav}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Search */}
          <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 sm:flex">
            <Search size={16} className="text-slate-400" />

            <input
              ref={searchInputRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                const route =
                  activeNav === "Projects"
                    ? "/projects"
                    : activeNav === "Team"
                      ? "/team"
                      : activeNav === "Activity"
                        ? "/activity"
                        : activeNav === "My Tasks"
                          ? "/tasks"
                          : "/dashboard";
                if (pathname !== route) router.push(route);
              }}
              aria-label={`Search ${activeNav.toLowerCase()}`}
              placeholder={
                activeNav === "Projects"
                  ? "Search projects..."
                  : activeNav === "Team"
                    ? "Search teams..."
                    : activeNav === "Activity"
                      ? "Search activity..."
                      : "Search tasks..."
              }
              className="w-32 bg-transparent text-sm outline-none placeholder:text-slate-400 md:w-44"
            />

            <kbd className="rounded border bg-white px-1.5 text-[10px] text-slate-400">
              Ctrl K
            </kbd>
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              onClick={toggleNotifications}
              aria-label={
                unreadCount > 0
                  ? `Activity notifications, ${unreadCount} unread`
                  : "Activity notifications"
              }
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              <Bell size={18} />

              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 top-12 z-50 w-[340px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Recent activity
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {unreadCount > 0
                        ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}`
                        : "You are up to date"}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new Event(WORKSPACE_ACTIVITY_CHANGED))}
                      aria-label="Refresh activity"
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                    >
                      <RefreshCw size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={markAllActivityRead}
                      disabled={unreadCount === 0}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-40"
                      aria-label="Mark all activity as read"
                    >
                      <Check size={15} />
                    </button>
                  <button
                    onClick={() => setShowNotifications(false)}
                    aria-label="Close activity notifications"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                  >
                    <X size={16} />
                  </button>
                  </div>
                </div>

                {!activeOrganizationId ? (
                  <p className="px-4 py-6 text-center text-sm text-slate-400">
                    Select a workspace to view activity.
                  </p>
                ) : isNotificationsLoading ? (
                  <p className="px-4 py-6 text-center text-sm text-slate-400">
                    Loading recent activity...
                  </p>
                ) : notificationsError ? (
                  <p className="px-4 py-6 text-center text-sm text-red-500">
                    {notificationsError}
                  </p>
                ) : visibleActivity.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-slate-400">
                    No activity to show yet.
                  </p>
                ) : (
                  <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    {visibleActivity.map((activity) => {
                      const actor =
                        activity.actor?.name ||
                        activity.actor?.email ||
                        "A workspace member";
                      const detail = `${activity.action
                        .replace(/_/g, " ")
                        .toLowerCase()} · ${activity.entityType
                        .replace(/_/g, " ")
                        .toLowerCase()}`;

                      return (
                        <div
                          key={activity.id}
                          className={`flex items-start gap-2 px-4 py-3 transition ${readActivityIds.has(activity.id) ? "bg-white" : "bg-indigo-50/60"}`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              markActivityRead(activity.id);
                              setShowNotifications(false);
                              router.push(`/activity?activityId=${activity.id}`);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="text-sm font-medium text-slate-800">
                              {actor} {detail}
                            </p>
                            <p className="mt-1 text-xs text-slate-400">
                              {new Date(activity.createdAt).toLocaleString()}
                            </p>
                          </button>
                          {!readActivityIds.has(activity.id) && (
                            <button
                              type="button"
                              onClick={() => markActivityRead(activity.id)}
                              aria-label="Mark activity as read"
                              className="shrink-0 rounded px-1.5 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="border-t border-slate-100 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      router.push("/activity");
                    }}
                    className="w-full text-center text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    View all activity
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Create New */}
          <button
            onClick={() => {
              setShowCreateModal(true);
              setShowNotifications(false);
            }}
            aria-label="Create new"
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-2.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 sm:px-4"
          >
            <Plus size={16} />
            <span className="hidden sm:inline">Create New</span>
          </button>
        </div>
      </header>

      {/* Common create chooser */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-new-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2
                  id="create-new-title"
                  className="text-lg font-semibold text-slate-900"
                >
                  Create new
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Choose what you want to add to WorkSphere.
                </p>
              </div>

              <button
                onClick={() => setShowCreateModal(false)}
                aria-label="Close create menu"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              {createOptions.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.title}
                    type="button"
                    disabled={option.disabled}
                    onClick={() => {
                      if (option.disabled) return;
                      setShowCreateModal(false);
                      router.push(option.href);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-indigo-200 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-slate-200 disabled:hover:bg-white"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                      <Icon size={18} />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-slate-800">
                        {option.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {option.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}