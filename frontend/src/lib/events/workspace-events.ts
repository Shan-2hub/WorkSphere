export const WORKSPACE_ACTIVITY_CHANGED = "worksphere:activity-changed";
export const WORKSPACE_PROJECTS_CHANGED = "worksphere:projects-changed";
export const WORKSPACE_TASKS_CHANGED = "worksphere:tasks-changed";
export const WORKSPACE_ORGANIZATIONS_CHANGED =
  "worksphere:organizations-changed";

export function dispatchWorkspaceEvent(eventName: string): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(eventName));
  }
}
