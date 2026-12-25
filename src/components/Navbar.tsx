"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, ExternalLink, Shield, Trophy } from "lucide-react";
import { APPFUT_PUBLIC_URL } from "@/components/StatsExplorer";

const LINKS = [
  { href: "/", label: "Início", icon: Trophy },
  { href: "/stats", label: "Stats 2026.2", icon: BarChart3 },
  { href: "/admin", label: "Admin", icon: Shield },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[#222e42] bg-[#121824]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-3 group">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/images/logo.png"
            alt="SocietyFC"
            className="h-10 w-10 rounded-full ring-2 ring-[#2563eb]/40 group-hover:ring-amber-400/60 transition shadow-md"
          />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="font-oswald text-base font-bold tracking-wider text-white">
                SOCIETYFC
              </span>
              <span className="rounded bg-amber-400/15 border border-amber-400/35 px-1.5 py-0.5 font-oswald text-[10px] font-bold tracking-wider text-amber-300">
                2026.2
              </span>
            </div>
            <div className="text-[11px] font-medium text-[#94a3b8]">
              Ballon d&apos;Or Awards
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-1.5">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/"
                ? pathname === "/"
                : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition ${
                  active
                    ? "bg-[#2563eb] text-white shadow-sm shadow-[#2563eb]/30"
                    : "text-[#94a3b8] hover:text-white hover:bg-[#182232]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden xs:inline sm:inline">{label}</span>
              </Link>
            );
          })}
          <a
            href={APPFUT_PUBLIC_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1 rounded-lg border border-[#222e42] bg-[#182232] px-3 py-1.5 text-xs font-medium text-[#60a5fa] hover:text-white hover:border-[#3b82f6]/50 transition"
          >
            App-fut
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </nav>
      </div>
    </header>
  );
}
