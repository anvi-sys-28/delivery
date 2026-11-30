import { ApiClient, ApiError } from "@flp/api-client";
import { useAuthStore } from "@/stores/auth.store";

const baseUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:4000";

export const api = new ApiClient({
  baseUrl,
  getAccessToken: () => useAuthStore.getState().accessToken,
  getRefreshToken: () => useAuthStore.getState().refreshToken,
  onTokens: (tokens) => {
    if (tokens) useAuthStore.getState().setTokens(tokens);
  },
  onUnauthorized: () => {
    useAuthStore.getState().clear();
    if (window.location.pathname !== "/login") {
      window.location.assign("/login");
    }
  },
});

export { ApiError };
export const API_BASE_URL = baseUrl;
