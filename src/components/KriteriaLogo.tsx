"use client";

import { cn } from "@/lib/utils";

interface KriteriaLogoProps {
  className?: string;
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
}

export function KriteriaLogo({
  className,
  showWordmark = true,
  size = "md",
}: KriteriaLogoProps) {
  const iconDim = size === "sm" ? 26 : size === "lg" ? 38 : 32;

  return (
    <span className={cn("inline-flex items-center gap-2.5 group select-none", className)}>
      <span
        className="relative flex items-center justify-center rounded-xl bg-[#0E1116] shadow-sm transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        style={{ width: iconDim, height: iconDim }}
      >
        <svg
          width={iconDim * 0.68}
          height={iconDim * 0.68}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          {/* Three interlocking optical comparison prisms (A, B, C) */}
          <rect
            x="3"
            y="6"
            width="4.2"
            height="14"
            rx="1.6"
            transform="rotate(-10 3 6)"
            fill="#7C8BFF"
            className="transition-transform duration-300 origin-bottom group-hover:-translate-y-0.5"
          />
          <rect
            x="10"
            y="3.5"
            width="4.2"
            height="17"
            rx="1.6"
            fill="#34D399"
            className="transition-transform duration-300 origin-bottom group-hover:-translate-y-1"
          />
          <rect
            x="16.8"
            y="7.5"
            width="4.2"
            height="12.5"
            rx="1.6"
            transform="rotate(10 16.8 7.5)"
            fill="#FB923C"
            className="transition-transform duration-300 origin-bottom group-hover:-translate-y-0.5"
          />
        </svg>
      </span>
      {showWordmark && (
        <span
          className={cn(
            "font-bold tracking-[-0.035em] text-[#0E1116]",
            size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-[1.18rem]"
          )}
        >
          Kriteria
        </span>
      )}
    </span>
  );
}
