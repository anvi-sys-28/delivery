import { API_BASE_URL } from "@/lib/api";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Streams binary/CSV responses that the JSON api-client cannot parse, keeping
 * the bearer token out of URLs.
 */
export async function downloadFromApi(path: string, filename: string): Promise<void> {
  const token = useAuthStore.getState().accessToken;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
