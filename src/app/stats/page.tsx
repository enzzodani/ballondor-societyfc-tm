"use client";

import Link from "next/link";
import { Vote } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { StatsExplorer } from "@/components/StatsExplorer";

export default function StatsPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10 space-y-8">
        <StatsExplorer />
        <div className="flex justify-center pt-2">
          <Link
            href="/#votar"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 px-8 py-3 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/20 hover:brightness-110 transition"
          >
            <Vote className="h-4 w-4" />
            Ir para Votação
          </Link>
        </div>
      </main>
    </div>
  );
}
