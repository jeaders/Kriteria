"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Archive, Database, Plus, Scale, Menu, X } from "lucide-react";
import { useState } from "react";
import { KriteriaLogo } from "./KriteriaLogo";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Confronta", icon: Scale },
  { href: "/archivio", label: "Archivio", icon: Archive },
  { href: "/fonti", label: "Fonti & AI", icon: Database },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#0E1116]/[0.06] bg-[#F8F7F4]/82 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="focus:outline-none" onClick={() => setMobileOpen(false)}>
          <KriteriaLogo />
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-1 rounded-full bg-[#F0EEE9]/90 p-1 border border-[#0E1116]/[0.06]">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13.5px] font-medium transition-colors whitespace-nowrap",
                  isActive ? "text-[#0E1116]" : "text-[#4B525E] hover:text-[#0E1116]"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="kriteria-nav-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white shadow-[0_1px_4px_rgba(14,17,22,0.09)] border border-[#0E1116]/[0.06]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" strokeWidth={2} />
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right Utility */}
        <div className="hidden md:flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 border border-[#0E1116]/[0.07] px-3 py-1 text-[12px] font-medium text-[#4B525E]">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#0D9468] opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0D9468]" />
            </span>
            Dati live verificati
          </span>

          {pathname !== "/" && (
            <Link
              href="/#confronta"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0E1116] px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition-all hover:bg-[#232833] hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuovo
            </Link>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden inline-flex items-center justify-center rounded-xl p-2 text-[#0E1116] hover:bg-[#F0EEE9] transition-colors"
          aria-label="Apri menu di navigazione"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          className="md:hidden border-t border-[#0E1116]/[0.06] bg-[#F8F7F4] px-4 py-3 space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-white text-[#0E1116] shadow-xs border border-[#0E1116]/[0.07]"
                    : "text-[#4B525E] hover:bg-[#F0EEE9]"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </motion.div>
      )}
    </header>
  );
}
