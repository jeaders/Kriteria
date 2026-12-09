export const KRITERIA_USER_AGENT =
  "Kriteria/1.0 (https://kriteria.app; contact@kriteria.app) NextJS-RealData-Engine";

export async function fetchWithTimeout(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs = 9000, headers, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...rest,
      signal: controller.signal,
      headers: {
        "User-Agent": KRITERIA_USER_AGENT,
        Accept: "application/json, text/html;q=0.9, */*;q=0.8",
        ...headers,
      },
      cache: "no-store",
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJsonSafe<T>(
  url: string,
  timeoutMs = 9000,
  retries = 1
): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchWithTimeout(url, { timeoutMs });
      if (!res.ok) {
        if (attempt < retries && (res.status === 429 || res.status >= 500)) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
          continue;
        }
        return null;
      }
      return (await res.json()) as T;
    } catch {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        continue;
      }
      return null;
    }
  }
  return null;
}

export function isAllowedImageHost(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "upload.wikimedia.org" ||
      host === "commons.wikimedia.org" ||
      host.endsWith(".wikimedia.org") ||
      host === "images.openfoodfacts.org" ||
      host.endsWith(".openfoodfacts.org") ||
      host === "covers.openlibrary.org"
    );
  } catch {
    return false;
  }
}
