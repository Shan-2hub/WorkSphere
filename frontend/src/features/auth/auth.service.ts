import { apiClient } from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";
import { tokenStorage } from "@/lib/auth/token-storage";
import type { AuthPayload, AuthUser, ApiResponse } from "@/lib/api/types";

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  name: string;
  email: string;
  password: string;
}

export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthUser> {
    const response = await apiClient.post<ApiResponse<AuthPayload>>(
      API_ENDPOINTS.auth.login,
      credentials,
      { skipAuth: true, skipRefresh: true }
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Login failed");
    }

    tokenStorage.setTokens(
      response.data.accessToken,
      response.data.refreshToken
    );

    return response.data.user;
  },

  async register(credentials: RegisterCredentials): Promise<AuthUser> {
    const response = await apiClient.post<ApiResponse<AuthPayload>>(
      API_ENDPOINTS.auth.register,
      credentials,
      { skipAuth: true, skipRefresh: true }
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Registration failed");
    }

    tokenStorage.setTokens(
      response.data.accessToken,
      response.data.refreshToken
    );

    return response.data.user;
  },

  async getCurrentUser(): Promise<AuthUser> {
    const response = await apiClient.get<ApiResponse<AuthUser>>(
      API_ENDPOINTS.auth.me
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || "Failed to fetch current user");
    }

    return response.data;
  },

  async logout(): Promise<void> {
    const refreshToken = tokenStorage.getRefreshToken();

    try {
      if (refreshToken) {
        await apiClient.post(
          API_ENDPOINTS.auth.logout,
          { refreshToken },
          { skipAuth: true, skipRefresh: true }
        );
      }
    } finally {
      tokenStorage.clearTokens();
    }
  },
};
