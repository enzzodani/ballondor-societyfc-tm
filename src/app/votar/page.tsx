"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { StatsExplorer } from "@/components/StatsExplorer";
import { VotingSection } from "@/components/VotingSection";

function VotePageInner() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code") ?? "";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-10 space-y-14">
      <VotingSection initialCode={code} />
      <div className="border-t border-[#222e42] pt-12">
        <StatsExplorer compactHeader />
      </div>
    </div>
  );
}

export default function VotePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="py-24 text-center text-[#94a3b8]">
              Carregando votação...
            </div>
          }
        >
          <VotePageInner />
        </Suspense>
      </main>
    </div>
  );
}
