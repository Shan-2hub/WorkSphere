import {
  LayoutDashboard, FolderKanban, CheckSquare, Users, Activity
} from "lucide-react";

export const navItems = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Projects", icon: FolderKanban },
  { label: "My Tasks", icon: CheckSquare },
  { label: "Team", icon: Users },
  { label: "Activity", icon: Activity },
];

export const projects = [
  { name: "Website Redesign", category: "Design", progress: 78, tasks: "24/31", color: "violet", deadline: "Dec 12" },
  { name: "Mobile Application", category: "Development", progress: 42, tasks: "18/43", color: "blue", deadline: "Dec 18" },
  { name: "Marketing Campaign", category: "Marketing", progress: 91, tasks: "33/36", color: "emerald", deadline: "Dec 05" },
  { name: "Product Launch", category: "Product", progress: 24, tasks: "8/34", color: "orange", deadline: "Dec 22" },
];

export const tasks = [
  { title: "Finalize homepage wireframes", project: "Website Redesign", assignee: "SC", status: "In Progress", priority: "High", date: "Nov 27" },
  { title: "Review API architecture", project: "Mobile Application", assignee: "AK", status: "Review", priority: "Medium", date: "Nov 28" },
  { title: "Prepare campaign assets", project: "Marketing Campaign", assignee: "JD", status: "Completed", priority: "Low", date: "Nov 25" },
  { title: "Set up CI/CD pipeline", project: "Mobile Application", assignee: "SC", status: "In Progress", priority: "High", date: "Nov 29" },
];

export const activities = [
  { name: "Sarah Chen", initials: "SC", action: "completed a task", target: "Design homepage mockups", time: "12 minutes ago" },
  { name: "Alex Kumar", initials: "AK", action: "created a project", target: "Mobile Application", time: "1 hour ago" },
  { name: "Jessica Davis", initials: "JD", action: "commented on", target: "Marketing Campaign", time: "3 hours ago" },
  { name: "Michael Lee", initials: "ML", action: "updated task status", target: "API Integration", time: "5 hours ago" },
];

export const colorMap: Record<string, string> = {
  violet: "bg-violet-500",
  blue: "bg-blue-500",
  emerald: "bg-emerald-500",
  orange: "bg-orange-500",
};

