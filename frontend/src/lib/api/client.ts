import { tokenStorage } from "@/lib/auth/token-storage";
import type { ApiResponse } from "./types";
import { ApiError } from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

let refreshPromise: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = tokenStorage.getRefreshToken();

  if (!refreshToken) {
    tokenStorage.clearTokens();
    return false;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refreshToken }),
    });

    if (!response.ok) {
      tokenStorage.clearTokens();
      return false;
    }

    const result = await response.json();

    const accessToken = result?.data?.accessToken;
    const newRefreshToken = result?.data?.refreshToken;

    if (!accessToken || !newRefreshToken) {
      tokenStorage.clearTokens();
      return false;
    }

    tokenStorage.setTokens(accessToken, newRefreshToken);
    return true;
  } catch {
    tokenStorage.clearTokens();
    return false;
  }
}

interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
  skipRefresh?: boolean;
  responseType?: "json" | "blob";
  jsonContentType?: boolean;
}

async function performRequest<T>(
  endpoint: string,
  options: RequestOptions = {},
  retry = true
): Promise<T> {
  const {
    skipAuth,
    skipRefresh,
    responseType = "json",
    jsonContentType = true,
    ...fetchOptions
  } = options;

  const headers = new Headers(fetchOptions.headers);
  if (jsonContentType && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const accessToken = tokenStorage.getAccessToken();

    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...fetchOptions,
    headers,
  });

  if (response.status === 401 && retry && !skipRefresh && !skipAuth) {
    if (!refreshPromise) {
      refreshPromise = refreshAccessToken().finally(() => {
        refreshPromise = null;
      });
    }

    const refreshed = await refreshPromise;

    if (refreshed) {
      return performRequest<T>(endpoint, options, false);
    }

    tokenStorage.clearTokens();
  }

  const contentType = response.headers.get("content-type");
  const body = responseType === "blob" && response.ok
    ? await response.blob()
    : contentType?.includes("application/json")
      ? await response.json()
      : null;

  if (!response.ok) {
    throw new ApiError(
      body?.message || `Request failed with status ${response.status}`,
      response.status,
      body
    );
  }

  return body as T;
}

async function performUpload<T>(
  endpoint: string,
  file: File,
  onProgress?: (percent: number | null) => void,
  retry = true,
): Promise<T> {
  const xhr = new XMLHttpRequest();
  xhr.open("POST", `${API_BASE_URL}${endpoint}`);
  xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
  xhr.setRequestHeader("X-File-Name", file.name);

  const accessToken = tokenStorage.getAccessToken();
  if (accessToken) {
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
  }

  xhr.upload.onprogress = (event) => {
    onProgress?.(
      event.lengthComputable && event.total > 0
        ? Math.round((event.loaded / event.total) * 100)
        : null,
    );
  };

  const result = await new Promise<{ status: number; body: string; contentType: string }>(
    (resolve, reject) => {
      xhr.onload = () =>
        resolve({
          status: xhr.status,
          body: xhr.responseText,
          contentType: xhr.getResponseHeader("content-type") || "",
        });
      xhr.onerror = () => reject(new Error("File upload failed due to a network error."));
      xhr.onabort = () => reject(new Error("File upload was cancelled."));
      xhr.send(file);
    },
  );

  if (result.status === 401 && retry) {
    if (!refreshPromise) {
      refreshPromise = refreshAccessToken().finally(() => {
        refreshPromise = null;
      });
    }

    if (await refreshPromise) {
      return performUpload<T>(endpoint, file, onProgress, false);
    }

    tokenStorage.clearTokens();
  }

  const body =
    result.contentType.includes("application/json") && result.body
      ? JSON.parse(result.body)
      : null;

  if (result.status < 200 || result.status >= 300) {
    throw new ApiError(
      body?.message || `Request failed with status ${result.status}`,
      result.status,
      body,
    );
  }

  return body as T;
}

export const apiClient = {
  get<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return performRequest<T>(endpoint, {
      ...options,
      method: "GET",
    });
  },

  post<T>(
    endpoint: string,
    data?: unknown,
    options?: RequestOptions
  ): Promise<T> {
    return performRequest<T>(endpoint, {
      ...options,
      method: "POST",
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  },

  put<T>(
    endpoint: string,
    data?: unknown,
    options?: RequestOptions
  ): Promise<T> {
    return performRequest<T>(endpoint, {
      ...options,
      method: "PUT",
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  },

  patch<T>(
    endpoint: string,
    data?: unknown,
    options?: RequestOptions
  ): Promise<T> {
    return performRequest<T>(endpoint, {
      ...options,
      method: "PATCH",
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  },

  delete<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return performRequest<T>(endpoint, {
      ...options,
      method: "DELETE",
    });
  },

  upload<T>(
    endpoint: string,
    file: File,
    onProgress?: (percent: number | null) => void,
  ): Promise<T> {
    return performUpload<T>(endpoint, file, onProgress);
  },

  download(endpoint: string): Promise<Blob> {
    return performRequest<Blob>(endpoint, {
      method: "GET",
      responseType: "blob",
    });
  },
};

export type { ApiResponse };
