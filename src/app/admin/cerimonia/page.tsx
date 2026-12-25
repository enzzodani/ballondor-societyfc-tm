"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Sparkles,
  Trophy,
} from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { getCategoryBadgeSrc, getMedalSrc } from "@/lib/assets";
import type { CategoryResult, Edition } from "@/lib/types";

interface CeremonyData {
  edition: Edition;
  voterStats: { total: number; voted: number };
  results: CategoryResult[];
}

export default function CeremonyPage() {
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

  const [data, setData] = useState<CeremonyData | null>(null);
  const [selectedCatIdx, setSelectedCatIdx] = useState(0);
  // Quantos colocados já foram revelados na categoria atual (começa do último para o 1º!)
  const [revealedCount, setRevealedCount] = useState(0);
  const [publishing, setPublishing] = useState(false);

  const loadCeremony = useCallback(async () => {
    const res = await fetch("/api/admin/ceremony", { cache: "no-store" });
    if (res.status === 401) {
      setUnlocked(false);
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as CeremonyData;
      setData(json);
      setUnlocked(true);
    }
  }, []);

  useEffect(() => {
    loadCeremony();
  }, [loadCeremony]);

  const currentResult = data?.results[selectedCatIdx] ?? null;
  const maxShow = currentResult
    ? currentResult.category.slug === "ballon-dor"
      ? Math.min(10, currentResult.standings.length)
      : Math.min(3, currentResult.standings.length)
    : 0;

  const revealNext = useCallback(() => {
    setRevealedCount((c) => Math.min(maxShow, c + 1));
  }, [maxShow]);

  // Suporte a teclado para apresentação no projetor (Espaço ou Seta Direita)
  useEffect(() => {
    if (!unlocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowRight") {
        e.preventDefault();
        revealNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [unlocked, revealNext]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "ceremony", secret: pin }),
    });
    if (!res.ok) {
      const j = await res.json();
      setPinError(j.error || "PIN incorreto.");
      return;
    }
    setPin("");
    await loadCeremony();
  };

  const handlePublish = async () => {
    if (
      !confirm(
        "Publicar resultados oficialmente? A página inicial (/) virará a Landing Page pública com todos os vencedores."
      )
    ) {
      return;
    }
    setPublishing(true);
    try {
      const res = await fetch("/api/admin/ceremony", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish_edition" }),
      });
      if (res.ok) {
        await loadCeremony();
      }
    } finally {
      setPublishing(false);
    }
  };

  if (unlocked === false) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="gold-card max-w-md w-full rounded-3xl p-8 space-y-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300">
            <Lock className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-black gold-text">Cofre da Cerimônia</h1>
            <p className="text-xs text-zinc-400">
              Digite o <strong>PIN exclusivo da cerimônia</strong> para acessar a apuração secreta e abrir o modo telão.
            </p>
          </div>
          <form onSubmit={handleUnlock} className="space-y-4">
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="PIN da Cerimônia"
              autoFocus
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-center font-mono text-xl tracking-[0.4em] text-amber-200 focus:border-amber-400 focus:outline-none"
            />
            {pinError && <p className="text-xs text-red-400">{pinError}</p>}
            <button
              type="submit"
              className="w-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 py-3 text-sm font-bold text-zinc-950"
            >
              Destravar Cerimônia
            </button>
          </form>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Voltar ao Admin
          </Link>
        </div>
      </div>
    );
  }

  if (unlocked === null || !data || !currentResult) {
    return (
      <div className="min-h-screen flex items-center justify-center text-zinc-400">
        Preparando cerimônia...
      </div>
    );
  }

  // Standings revelados de baixo para cima (ex: 10º -> 9º -> ... -> 1º)
  const sliceToReveal = currentResult.standings.slice(0, maxShow);
  const revealedStandings = sliceToReveal.slice(maxShow - revealedCount);
  const winnerRevealed = revealedCount === maxShow && maxShow > 0;

  const isAuto = currentResult.category.kind === "auto_stat";
  const unit =
    currentResult.category.stat_metric === "goals"
      ? "gols"
      : currentResult.category.stat_metric === "assists"
      ? "assistências"
      : "pts";

  return (
    <div className="min-h-screen flex flex-col bg-[#050507]">
      {/* Barra de controle discreta */}
      <header className="border-b border-amber-500/15 bg-zinc-950/90 px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Admin
            </Link>
            <div className="text-xs text-zinc-400">
              <span className="font-bold text-amber-300">{data.edition.title}</span> •{" "}
              {data.voterStats.voted}/{data.voterStats.total} votos computados
            </div>
          </div>

          <div className="flex items-center gap-2">
            {data.edition.status === "published" ? (
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-4 py-1.5 text-xs font-bold text-emerald-300"
              >
                <Globe className="h-3.5 w-3.5" /> Publicado na Home
              </Link>
            ) : (
              <button
                onClick={handlePublish}
                disabled={publishing}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Globe className="h-3.5 w-3.5" />
                {publishing ? "Publicando..." : "Publicar Resultados na Home"}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Seletor de Categorias */}
      <div className="border-b border-zinc-900 bg-zinc-950/50 px-4 py-3">
        <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto">
          {data.results.map((r, idx) => (
            <button
              key={r.category.id}
              onClick={() => {
                setSelectedCatIdx(idx);
                setRevealedCount(0);
              }}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                idx === selectedCatIdx
                  ? "bg-amber-400 text-zinc-950"
                  : "bg-zinc-900 text-zinc-400 hover:text-zinc-100 border border-zinc-800"
              }`}
            >
              {r.category.name}
            </button>
          ))}
        </div>
      </div>

      {/* Palco Principal (Telão / Projetor) */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-between px-4 py-10 gap-8">
        <div className="text-center space-y-3">
          <div className="flex justify-center items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/images/logo.png"
              alt="SocietyFC"
              className="h-12 w-12 rounded-full ring-2 ring-[#2563eb]/50"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={getCategoryBadgeSrc(currentResult.category.slug)}
              alt={currentResult.category.name}
              className="h-14 w-14 object-contain drop-shadow-[0_0_16px_rgba(212,175,55,0.45)]"
            />
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3b82f6]/40 bg-[#2563eb]/15 px-4 py-1 text-xs font-bold uppercase tracking-[0.25em] text-[#60a5fa]">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            {isAuto ? "Prêmio por Estatística Oficial" : "Resultado da Votação"}
          </div>
          <h1 className="font-oswald text-4xl sm:text-6xl font-bold uppercase tracking-wide gold-text">
            {currentResult.category.name}
          </h1>
        </div>

        {/* Área de Revelação */}
        <div className="w-full space-y-3">
          {maxShow === 0 ? (
            <div className="gold-card rounded-3xl p-12 text-center text-zinc-400">
              Ainda não há votos ou estatísticas registradas para esta categoria.
            </div>
          ) : revealedCount === 0 ? (
            <div className="gold-card rounded-3xl p-14 text-center space-y-4">
              <Trophy className="mx-auto h-16 w-16 text-amber-400/60" />
              <p className="text-lg text-zinc-300">
                Pronto para revelar o Top {maxShow}?
              </p>
              <p className="text-xs text-zinc-500">
                Pressione <kbd className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-zinc-300">Espaço</kbd> ou clique em &quot;Revelar próximo&quot;.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {revealedStandings.map((s) => {
                const isWinner = s.rank === 1;
                const medalSrc = getMedalSrc(s.rank);
                return (
                  <div
                    key={s.player_id}
                    className={`animate-fade-in-up rounded-2xl border px-6 py-4 flex items-center justify-between gap-4 ${
                      isWinner
                        ? "sfc-gala-card border-amber-300/75 py-7 shadow-2xl shadow-amber-500/20"
                        : "bg-[#121824]/90 border-[#222e42]"
                    }`}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      {medalSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={medalSrc}
                          alt={`${s.rank}º`}
                          className={`${isWinner ? "h-14 w-14" : "h-11 w-11"} shrink-0 object-contain drop-shadow`}
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#182232] border border-[#222e42] font-oswald text-xl font-bold text-amber-300">
                          {s.rank}º
                        </div>
                      )}
                      <PlayerAvatar
                        name={s.name}
                        icon={s.icon}
                        size={isWinner ? "xl" : "md"}
                      />
                      <div className="min-w-0">
                        <div
                          className={`font-black truncate ${
                            isWinner
                              ? "text-2xl sm:text-4xl gold-text"
                              : "text-lg sm:text-2xl text-zinc-100"
                          }`}
                        >
                          {s.name}
                        </div>
                        <div className="text-xs sm:text-sm text-zinc-400">
                          {s.stats.season_games} jogos • {s.stats.goals} gols •{" "}
                          {s.stats.assists} assists
                          {!isAuto && s.first_place_votes > 0
                            ? ` • ${s.first_place_votes}x em 1º lugar`
                            : ""}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono font-black ${
                          isWinner
                            ? "text-3xl sm:text-5xl text-amber-300"
                            : "text-xl sm:text-2xl text-amber-200/90"
                        }`}
                      >
                        {s.points}
                      </div>
                      <div className="text-xs uppercase tracking-widest text-zinc-400">
                        {unit}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Controles do Apresentador */}
        <div className="flex flex-wrap items-center justify-center gap-3 pb-4">
          <button
            onClick={() => setRevealedCount(0)}
            disabled={revealedCount === 0}
            className="inline-flex items-center gap-2 rounded-full border border-zinc-700 px-5 py-3 text-xs font-semibold text-zinc-300 hover:bg-zinc-900 disabled:opacity-30"
          >
            <EyeOff className="h-4 w-4" /> Ocultar tudo
          </button>

          <button
            onClick={revealNext}
            disabled={winnerRevealed || maxShow === 0}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 px-8 py-3.5 text-sm font-black text-zinc-950 shadow-xl shadow-amber-500/25 hover:brightness-110 transition disabled:opacity-40"
          >
            <Eye className="h-4 w-4" />
            {winnerRevealed
              ? "Vencedor Revelado!"
              : `Revelar ${maxShow - revealedCount}º Lugar`}
          </button>

          <button
            onClick={() => setRevealedCount(maxShow)}
            disabled={winnerRevealed || maxShow === 0}
            className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 px-5 py-3 text-xs font-semibold text-amber-200 hover:bg-amber-400/10 disabled:opacity-30"
          >
            Revelar todos
          </button>
        </div>
      </main>
    </div>
  );
}
