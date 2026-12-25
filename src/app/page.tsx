"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BarChart3,
  Lock,
  Sparkles,
  Trophy,
  Vote,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Countdown } from "@/components/Countdown";
import { PublishedResultsView } from "@/components/PublishedResultsView";
import { getCategoryBadgeSrc } from "@/lib/assets";
import type { Category, CategoryResult, Edition } from "@/lib/types";

interface EditionResponse {
  edition: Edition;
  categories: Category[];
  editions: Array<{ slug: string; title: string; season_name: string; status: string }>;
  voterStats: { total: number; voted: number };
  results: CategoryResult[] | null;
  serverNow: string;
}

export default function HomePage() {
  const [data, setData] = useState<EditionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (slug?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = slug ? `?slug=${encodeURIComponent(slug)}` : "";
      const res = await fetch(`/api/public/edition${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Falha ao carregar dados da premiação.");
      const json = (await res.json()) as EditionResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro inesperado.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const edition = data?.edition;
  const deadlinePassed = edition
    ? new Date(data.serverNow).getTime() > new Date(edition.voting_ends_at).getTime()
    : false;
  const isVotingOpen = edition?.status === "voting_open" && !deadlinePassed;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-1">
        {loading ? (
          <div className="mx-auto max-w-4xl px-4 py-24 text-center text-zinc-400">
            Carregando premiação...
          </div>
        ) : error || !data || !edition ? (
          <div className="mx-auto max-w-4xl px-4 py-24 text-center text-red-400">
            {error || "Edição não encontrada."}
          </div>
        ) : edition.status === "published" && data.results ? (
          <PublishedResultsView
            edition={edition}
            results={data.results}
            editions={data.editions}
            onSelectEdition={(slug) => load(slug)}
          />
        ) : (
          <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16 space-y-14">
            {/* Hero */}
            <section className="sfc-gala-card rounded-3xl px-6 py-10 sm:p-12 text-center space-y-6 animate-fade-in-up">
              <div className="flex justify-center items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/images/logo.png"
                  alt="SocietyFC"
                  className="h-16 w-16 sm:h-20 sm:w-20 rounded-full ring-2 ring-[#2563eb]/50 shadow-xl"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/badges/bola_de_ouro.png"
                  alt="Ballon d'Or"
                  className="h-16 w-16 sm:h-20 sm:w-20 object-contain drop-shadow-[0_0_20px_rgba(212,175,55,0.45)]"
                />
              </div>

              <div className="inline-flex items-center gap-2 rounded-full border border-[#3b82f6]/40 bg-[#2563eb]/15 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#60a5fa]">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                {edition.group_name} • Temporada {edition.season_name}
              </div>

              <h1 className="font-oswald text-4xl sm:text-6xl font-bold uppercase tracking-wide gold-text">
                {edition.title}
              </h1>

              <p className="mx-auto max-w-2xl text-sm sm:text-base text-[#94a3b8]">
                {edition.subtitle}
              </p>

              {/* Status & Countdown */}
              <div className="pt-2 flex flex-col items-center gap-6">
                {edition.status === "draft" ? (
                  <div className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900 px-5 py-2 text-sm text-zinc-300">
                    <Lock className="h-4 w-4 text-amber-400" />
                    Votação em preparação — em breve será aberta!
                  </div>
                ) : isVotingOpen ? (
                  <>
                    <Countdown
                      targetIso={edition.voting_ends_at}
                      serverNowIso={data.serverNow}
                      onExpire={() => load()}
                    />
                    <div className="flex flex-col sm:flex-row items-center gap-3 pt-2 w-full sm:w-auto">
                      <Link
                        href="/votar"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 px-8 py-3.5 text-sm sm:text-base font-bold text-zinc-950 shadow-lg shadow-amber-500/25 hover:brightness-110 transition"
                      >
                        <Vote className="h-5 w-5" />
                        Votar com meu código
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <Link
                        href="/stats"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-amber-400/30 bg-zinc-900/80 px-6 py-3.5 text-sm sm:text-base font-semibold text-amber-200 hover:bg-zinc-800 transition"
                      >
                        <BarChart3 className="h-5 w-5" />
                        Ver Estatísticas 2026.2
                      </Link>
                    </div>
                    {data.voterStats.total > 0 && (
                      <p className="text-xs text-zinc-500">
                        {data.voterStats.voted} de {data.voterStats.total} atletas já registraram seus votos • Resultados secretos até a cerimônia presencial
                      </p>
                    )}
                  </>
                ) : (
                  <div className="gold-card max-w-xl rounded-2xl p-6 space-y-3">
                    <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-300">
                      <Lock className="h-3.5 w-3.5" />
                      Urnas Encerradas
                    </div>
                    <h2 className="text-xl font-bold text-zinc-100">
                      Resultados guardados a sete chaves!
                    </h2>
                    <p className="text-sm text-zinc-400">
                      A votação foi encerrada. Os vencedores de cada categoria serão revelados ao vivo na cerimônia presencial e publicados aqui logo em seguida.
                    </p>
                    <div className="pt-2">
                      <Link
                        href="/stats"
                        className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-amber-200 hover:bg-zinc-800 transition"
                      >
                        <BarChart3 className="h-4 w-4" />
                        Conferir Estatísticas da Temporada
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Categorias da Edição */}
            <section className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-bold text-zinc-100 flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-amber-400" />
                  Categorias da Temporada {edition.season_name}
                </h2>
                <span className="text-xs text-zinc-500">
                  {data.categories.length} prêmios
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="gold-card rounded-2xl p-5 flex flex-col justify-between gap-3 hover:border-[#3b82f6]/50 transition"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getCategoryBadgeSrc(cat.slug)}
                            alt={cat.name}
                            className="h-10 w-10 object-contain drop-shadow"
                          />
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              cat.kind === "auto_stat"
                                ? "bg-[#00c853]/15 text-[#00c853] border border-[#00c853]/30"
                                : "bg-[#2563eb]/20 text-[#60a5fa] border border-[#3b82f6]/35"
                            }`}
                          >
                            {cat.kind === "auto_stat" ? (
                              <>
                                <Award className="h-3 w-3" /> Estatística
                              </>
                            ) : (
                              <>
                                <Vote className="h-3 w-3" /> Top {cat.max_picks}
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                      <h3 className="font-oswald text-lg font-bold tracking-wide text-white">
                        {cat.name}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#94a3b8]">
                        {cat.description}
                      </p>
                    </div>
                    {cat.kind === "ranked" && cat.points_config.length > 0 && (
                      <div className="text-[11px] font-oswald tracking-wider text-amber-300/85 border-t border-[#222e42] pt-2.5">
                        PTS: {cat.points_config.join(" • ")}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-zinc-900 py-6 text-center text-xs text-zinc-600">
        Ballon d&apos;Or SocietyFC • Estatísticas integradas (somente leitura) com o App-fut
      </footer>
    </div>
  );
}
