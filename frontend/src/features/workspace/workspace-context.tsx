
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { projects as initialProjects } from "@/data/dashboard";
import {
  organizationService,
  type Organization,
} from "@/features/organizations/organization.service";
import type { AuthUser } from "@/lib/api/types";
import { WORKSPACE_ORGANIZATIONS_CHANGED } from "@/lib/events/workspace-events";

export interface WorkspaceProject {
  name: string;
  category: string;
  progress: number;
  tasks: string;
  color: string;
  deadline: string;
}

export interface WorkspaceContextValue {
  currentUser: AuthUser;
  activeNav: string;
  setActiveNav: (value: string) => void;

  search: string;
  setSearch: (value: string) => void;

  projects: WorkspaceProject[];
  addProject: (project: WorkspaceProject) => void;
  updateProject: (name: string, updates: Partial<WorkspaceProject>) => void;

  organizations: Organization[];
  activeOrganization: Organization | null;
  activeOrganizationId: string | null;
  setActiveOrganizationId: (id: string) => void;
  organizationsLoading: boolean;
  organizationsError: string | null;
  refreshOrganizations: () => Promise<Organization[]>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  children,
  currentUser,
}: {
  children: ReactNode;
  currentUser: AuthUser;
}) {
  const [activeNav, setActiveNav] = useState("Overview");
  const [search, setSearch] = useState("");

  // Legacy project state retained for Header and Sidebar compatibility.
  const [projects, setProjects] =
    useState<WorkspaceProject[]>(initialProjects);
  const [projectsLoaded, setProjectsLoaded] = useState(false);

  // Organization state.
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrganizationId, setActiveOrganizationId] =
    useState<string | null>(null);
  const [organizationsLoading, setOrganizationsLoading] = useState(true);
  const [organizationsError, setOrganizationsError] = useState<string | null>(
    null
  );

  // Load saved projects after the initial render to avoid hydration mismatch.
  useEffect(() => {
    let savedProjects: WorkspaceProject[] | null = null;

    try {
      const saved = localStorage.getItem("worksphere-projects");

      if (saved) {
        savedProjects = JSON.parse(saved) as WorkspaceProject[];
      }
    } catch {
      savedProjects = null;
    }

    queueMicrotask(() => {
      if (savedProjects) {
        setProjects(savedProjects);
      }

      setProjectsLoaded(true);
    });
  }, []);

  // Save projects only after the initial local-storage load is complete.
  useEffect(() => {
    if (!projectsLoaded) return;

    localStorage.setItem(
      "worksphere-projects",
      JSON.stringify(projects)
    );
  }, [projects, projectsLoaded]);

  // Fetch organizations manually when requested.
  const refreshOrganizations = async (): Promise<Organization[]> => {
    setOrganizationsLoading(true);
    setOrganizationsError(null);

    try {
      const fetchedOrganizations =
        await organizationService.getOrganizations();

      setOrganizations(fetchedOrganizations);

      return fetchedOrganizations;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to load organizations";

      setOrganizationsError(message);
      throw error;
    } finally {
      setOrganizationsLoading(false);
    }
  };

  // Fetch organizations when the provider mounts.
  useEffect(() => {
    let mounted = true;

    async function loadOrganizations() {
      try {
        const fetchedOrganizations =
          await organizationService.getOrganizations();

        if (!mounted) return;

        setOrganizations(fetchedOrganizations);

        setActiveOrganizationId((currentId) => {
          if (
            currentId &&
            fetchedOrganizations.some((org) => org.id === currentId)
          ) {
            return currentId;
          }

          return fetchedOrganizations[0]?.id ?? null;
        });
      } catch (error) {
        if (!mounted) return;

        setOrganizationsError(
          error instanceof Error
            ? error.message
            : "Failed to load organizations"
        );
      } finally {
        if (mounted) {
          setOrganizationsLoading(false);
        }
      }
    }

    void loadOrganizations();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function reloadOrganizations() {
      try {
        const fetchedOrganizations =
          await organizationService.getOrganizations();

        if (!mounted) return;

        setOrganizations(fetchedOrganizations);
        setActiveOrganizationId((currentId) => {
          if (
            currentId &&
            fetchedOrganizations.some((organization) => organization.id === currentId)
          ) {
            return currentId;
          }

          return fetchedOrganizations[0]?.id ?? null;
        });
      } catch (error) {
        if (mounted) {
          setOrganizationsError(
            error instanceof Error
              ? error.message
              : "Failed to refresh organizations",
          );
        }
      }
    }

    window.addEventListener(WORKSPACE_ORGANIZATIONS_CHANGED, reloadOrganizations);

    return () => {
      mounted = false;
      window.removeEventListener(
        WORKSPACE_ORGANIZATIONS_CHANGED,
        reloadOrganizations,
      );
    };
  }, []);

  const activeOrganization =
    organizations.find((org) => org.id === activeOrganizationId) ?? null;

  // Legacy project actions retained for existing components.
  const addProject = (project: WorkspaceProject) => {
    setProjects((current) => [project, ...current]);
  };

  const updateProject = (
    name: string,
    updates: Partial<WorkspaceProject>
  ) => {
    setProjects((current) =>
      current.map((project) =>
        project.name === name ? { ...project, ...updates } : project
      )
    );
  };

  return (
    <WorkspaceContext.Provider
      value={{
        currentUser,
        activeNav,
        setActiveNav,
        search,
        setSearch,
        projects,
        addProject,
        updateProject,
        organizations,
        activeOrganization,
        activeOrganizationId,
        setActiveOrganizationId,
        organizationsLoading,
        organizationsError,
        refreshOrganizations,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);

  if (!context) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }

  return context;
}
