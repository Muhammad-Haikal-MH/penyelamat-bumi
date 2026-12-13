const RAW_API_BASE = process.env.NEXT_PUBLIC_SUARABUMI_API_BASE_URL ?? "http://127.0.0.1:8000";

/**
 * Resolve backend base URL safely for both local dev and static production hosting.
 * Never call localhost/127.0.0.1 from a non-local browser origin.
 */
export function getApiBase(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    const isBrowserLocal = host === "localhost" || host === "127.0.0.1";
    const isTargetLocal =
      RAW_API_BASE.startsWith("http://localhost") ||
      RAW_API_BASE.startsWith("http://127.0.0.1");
    if (!isBrowserLocal && isTargetLocal) {
      return "";
    }
  }
  return RAW_API_BASE;
}
