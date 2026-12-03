
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Settings,
  Plus,
  X,
  LogOut,
  User,
  ChevronDown,
  ShieldCheck,
} from "lucide-react";

import { navItems } from "../../data/dashboard";
import { authService } from "@/features/auth/auth.service";
import {
  projectService,
  type Project,
} from "@/features/projects/project.service";
import { useWorkspace } from "@/features/workspace/workspace-context";
import {
  dispatchWorkspaceEvent,
  WORKSPACE_ORGANIZATIONS_CHANGED,
  WORKSPACE_PROJECTS_CHANGED,
} from "@/lib/events/workspace-events";

type SidebarProps = {
  activeNav: string;
  setActiveNav: (value: string) => void;
  mobileMenu: boolean;
  setMobileMenu: (value: boolean) => void;
};

export default function Sidebar({
  activeNav,
  setActiveNav,
  mobileMenu,
  setMobileMenu,
}: SidebarProps) {
  const router = useRouter();

  const {
    activeOrganization,
    activeOrganizationId,
    currentUser,
    organizationsLoading,
  } = useWorkspace();
  const canCreateProjects =
    activeOrganization !== null &&
    ["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(activeOrganization.role);
  const profileRole =
    currentUser.platformRole === "ADMIN"
      ? "Platform Admin"
      : activeOrganization
        ? activeOrganization.role
            .split("_")
            .map((part) => part[0] + part.slice(1).toLowerCase())
            .join(" ")
        : "No workspace";
  const visibleNavItems =
    currentUser.platformRole === "ADMIN"
      ? [...navItems, { label: "Platform Admin", icon: ShieldCheck }]
      : navItems;
  const initials = currentUser.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const closeMobileSidebar = () => {
    setMobileMenu(false);
  };

  // Load real projects belonging to the active organization.
  useEffect(() => {
    if (
      organizationsLoading ||
      !activeOrganization ||
      activeOrganization.id !== activeOrganizationId
    ) {
      return;
    }

    let cancelled = false;
    const organizationId = activeOrganization.id;

    async function loadProjects() {
      setProjectsLoading(true);
      setProjectsError(null);

      try {
        const result = await projectService.getAllProjects(
          organizationId
        );

        if (!cancelled) {
          setProjects(
            result.filter((project) => project.status !== "ARCHIVED")
          );
        }
      } catch (error) {
        if (!cancelled) {
          setProjects([]);
          setProjectsError(
            error instanceof Error
              ? error.message
              : "Unable to load projects"
          );
        }
      } finally {
        if (!cancelled) {
          setProjectsLoading(false);
        }
      }
    }

    void loadProjects();
    window.addEventListener(WORKSPACE_PROJECTS_CHANGED, loadProjects);

    return () => {
      cancelled = true;
      window.removeEventListener(WORKSPACE_PROJECTS_CHANGED, loadProjects);
    };
  }, [activeOrganization, activeOrganizationId, organizationsLoading]);

  // Navigate to a real project using its database ID.
  const openProject = (projectId: string) => {
    closeMobileSidebar();
    setActiveNav("Projects");

    router.push(
      `/projects/${encodeURIComponent(projectId)}`
    );
  };

  // Main navigation.
  const navigateTo = (label: string) => {
    const routes: Record<string, string> = {
      Overview: "/dashboard",
      Projects: "/projects",
      "My Tasks": "/tasks",
      Team: "/team",
      Activity: "/activity",
      "Platform Admin": "/platform",
    };

    setActiveNav(label);
    closeMobileSidebar();

    router.push(routes[label] ?? "/dashboard");
  };

  // Logout.
  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);
    setProfileMenuOpen(false);

    try {
      await authService.logout();
    } catch (error) {
      console.error("Logout request failed:", error);
    } finally {
      router.replace("/login");
      router.refresh();
      setLoggingOut(false);
    }
  };

  return (
    <>
      {/* Mobile overlay */}
      {mobileMenu && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={closeMobileSidebar}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[250px] flex-col overflow-y-auto border-r border-slate-200 bg-white transition-transform lg:translate-x-0 ${
          mobileMenu
            ? "translate-x-0"
            : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Brand */}
        <div className="flex h-[76px] items-center gap-3 border-b border-slate-100 px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 font-bold text-white">
            W
          </div>

          <span className="text-lg font-bold tracking-tight">
            WorkSphere
          </span>

          <button
            type="button"
            className="ml-auto lg:hidden"
            onClick={closeMobileSidebar}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Main navigation */}
        <div className="px-4 pt-7">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[1.5px] text-slate-400">
            Workspace
          </p>

          <div className="space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.label;

              return (
                <button
                  type="button"
                  key={item.label}
                  onClick={() => navigateTo(item.label)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon size={18} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Database-backed projects */}
        <div className="px-4 pt-8">
          <div className="mb-3 flex items-center justify-between px-3">
            <p className="text-[10px] font-bold uppercase tracking-[1.5px] text-slate-400">
              Your projects
            </p>

            {canCreateProjects && (
              <button
                type="button"
                onClick={() => navigateTo("Projects")}
                className="rounded-md p-1 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600"
                title="Create or manage projects"
                aria-label="Create or manage projects"
              >
                <Plus size={16} />
              </button>
            )}
          </div>

          <div className="max-h-[35vh] space-y-1 overflow-y-auto">
            {organizationsLoading || projectsLoading ? (
              <p className="px-3 py-2 text-xs text-slate-400">
                Loading projects...
              </p>
            ) : !activeOrganization ? (
              <p className="px-3 py-2 text-xs text-slate-400">
                Select an organization to view projects.
              </p>
            ) : projectsError ? (
              <button
                type="button"
                onClick={() =>
                  dispatchWorkspaceEvent(WORKSPACE_ORGANIZATIONS_CHANGED)
                }
                className="px-3 py-2 text-left text-xs text-red-500"
                title={projectsError}
              >
                Unable to load projects
              </button>
            ) : projects.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-400">
                No projects yet
              </p>
            ) : (
              projects.map((project) => (
                <button
                  type="button"
                  key={project.id}
                  onClick={() => openProject(project.id)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: project.color || "#6366f1",
                    }}
                  />

                  <span className="truncate">
                    {project.name}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Bottom section */}
        <div className="mt-auto p-4">
          {/* Settings */}
          <button
            type="button"
            onClick={() => {
              closeMobileSidebar();
              router.push("/settings");
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-500 hover:bg-slate-50"
          >
            <Settings size={18} />
            Settings
          </button>

          {/* Profile */}
          <div className="relative mt-2 border-t border-slate-100 px-2 pt-4">
            <button
              type="button"
              onClick={() =>
                setProfileMenuOpen((open) => !open)
              }
              className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-slate-50"
              aria-expanded={profileMenuOpen}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                {initials}
              </div>

              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {currentUser.name}
                </p>

                <p className="truncate text-xs text-slate-400" title={currentUser.email}>
                  {profileRole}
                </p>
              </div>

              <ChevronDown
                className={`ml-auto text-slate-400 transition-transform ${
                  profileMenuOpen ? "rotate-180" : ""
                }`}
                size={16}
              />
            </button>

            {profileMenuOpen && (
              <div className="absolute bottom-full left-2 right-2 z-[70] mb-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    closeMobileSidebar();
                    router.push("/settings");
                  }}
                  className="flex w-full items-center gap-3 px-4 py-3 text-sm text-slate-600 transition hover:bg-slate-50"
                >
                  <User size={16} />
                  Account settings
                </button>

                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => void handleLogout()}
                  className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-3 text-sm text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                >
                  <LogOut size={16} />
                  {loggingOut ? "Logging out..." : "Log out"}
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
