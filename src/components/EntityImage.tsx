"use client";

import { useState } from "react";
import { cn, getInitials, getSlotTheme, proxyImageUrl } from "@/lib/utils";
import { ImageOff } from "lucide-react";

interface EntityImageProps {
  src: string | null | undefined;
  alt: string;
  slotIndex?: number;
  className?: string;
  imgClassName?: string;
  mode?: "auto" | "cover" | "contain";
  showMissingLabel?: boolean;
  onClick?: () => void;
}

function shouldUseContain(rawSrc: string | null | undefined, mode: "auto" | "cover" | "contain"): boolean {
  if (mode === "contain") return true;
  if (mode === "cover") return false;
  if (!rawSrc) return false;
  const lower = rawSrc.toLowerCase();
  return (
    /\.png(\?|$)/.test(lower) ||
    /\.svg(\.png)?(\?|$)/.test(lower) ||
    lower.includes("transparent") ||
    lower.includes("openfoodfacts.org")
  );
}

export function EntityImage({
  src,
  alt,
  slotIndex = 0,
  className,
  imgClassName,
  mode = "auto",
  showMissingLabel = false,
  onClick,
}: EntityImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const proxied = proxyImageUrl(src);
  const theme = getSlotTheme(slotIndex);
  const useContain = shouldUseContain(src, mode);

  if (!proxied || failed) {
    return (
      <div
        onClick={onClick}
        className={cn(
          "relative flex flex-col items-center justify-center overflow-hidden select-none",
          className
        )}
        style={{
          background: `radial-gradient(circle at 30% 25%, ${theme.softBg}, #F0EEE9 85%)`,
        }}
      >
        <span
          className="font-serif text-3xl sm:text-4xl tracking-tight font-normal opacity-80"
          style={{ color: theme.text }}
        >
          {getInitials(alt)}
        </span>
        {showMissingLabel && (
          <span className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-[#78808E]">
            <ImageOff className="h-3 w-3" />
            Nessuna foto in archivio
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className={cn(
        "relative overflow-hidden bg-[#F2F0EB]",
        onClick && "cursor-zoom-in",
        className
      )}
    >
      {!loaded && <div className="absolute inset-0 skeleton-shimmer" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={proxied}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={cn(
          "h-full w-full transition-all duration-500 ease-out",
          useContain ? "object-contain p-2.5" : "object-cover object-center",
          loaded ? "opacity-100 scale-100" : "opacity-0 scale-[1.02]",
          imgClassName
        )}
      />
    </div>
  );
}
