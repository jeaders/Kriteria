import { fetchWithTimeout, isAllowedImageHost } from "@/lib/sources/http";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface CachedImage {
  buffer: ArrayBuffer;
  contentType: string;
  cachedAt: number;
}

const IMAGE_CACHE_TTL = 1000 * 60 * 60 * 6; // 6 hours
const MAX_CACHE_ENTRIES = 80;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const globalForImg = globalThis as typeof globalThis & {
  __kriteriaImageCache?: Map<string, CachedImage>;
};

const imageCache = globalForImg.__kriteriaImageCache ?? new Map<string, CachedImage>();
globalForImg.__kriteriaImageCache = imageCache;

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url")?.trim() ?? "";
  if (!rawUrl || !isAllowedImageHost(rawUrl)) {
    return NextResponse.json({ error: "URL immagine non consentito." }, { status: 400 });
  }

  const cached = imageCache.get(rawUrl);
  if (cached && Date.now() - cached.cachedAt < IMAGE_CACHE_TTL) {
    return new NextResponse(cached.buffer, {
      status: 200,
      headers: {
        "Content-Type": cached.contentType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-Cache": "HIT",
      },
    });
  }

  try {
    const res = await fetchWithTimeout(rawUrl, {
      timeoutMs: 10000,
      headers: {
        Accept: "image/webp,image/jpeg,image/png,image/*;q=0.8",
      },
    });

    if (!res.ok) {
      return NextResponse.json({ error: "Immagine non disponibile." }, { status: 404 });
    }

    const contentType = res.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return NextResponse.json({ error: "Contenuto non valido." }, { status: 400 });
    }

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "Dimensione immagine non supportata." }, { status: 400 });
    }

    if (imageCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = imageCache.keys().next().value;
      if (oldestKey) imageCache.delete(oldestKey);
    }
    imageCache.set(rawUrl, { buffer, contentType, cachedAt: Date.now() });

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-Cache": "MISS",
      },
    });
  } catch {
    return NextResponse.json({ error: "Errore recupero immagine." }, { status: 502 });
  }
}
