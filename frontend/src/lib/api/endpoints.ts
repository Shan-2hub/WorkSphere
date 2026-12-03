
export const API_ENDPOINTS = {
  auth: {
    register: "/auth/register",
    login: "/auth/login",
    refresh: "/auth/refresh",
    logout: "/auth/logout",
    me: "/auth/me",
    profile: "/auth/profile",
    password: "/auth/password",
  },
  invitations: {
    accept: "/invitations/accept",
  },
  organizations: "/organizations",
  health: "/health",
} as const;
