"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  Crown,
  Download,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Maximize2,
  Minimize2,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import {
  getCategoryBadgeSrc,
  getMedalSrc,
  resolveGoalSoundSrc,
} from "@/lib/assets";
import type { CategoryResult, Edition, RankedStanding } from "@/lib/types";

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
  const [showHallOfHonor, setShowHallOfHonor] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /**
   * stage controla a revelação passo a passo:
   * - Se maxShow > 3, existem `outsideCount = maxShow - 3` passos para revelar Nº..4º (stages 1..outsideCount).
   * - Se top3Count >= 2:
   *   - stage === finalistsStage: revela os finalistas do Top 3 sem mostrar a ordem/pontuação
   *   - stage === winnerStage: sobe o pódio revelando o 1º lugar (2º e 3º ainda ocultos)
   *   - stage === podiumCompleteStage: revela 2º e 3º lugares no pódio!
   * - Se top3Count === 1: pula direto para o 1º lugar.
   */
  const [stage, setStage] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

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

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  };

  const currentResult = data?.results[selectedCatIdx] ?? null;

  const {
    maxShow,
    outsideCount,
    top3,
    finalistsOrdered,
    finalistsStage,
    winnerStage,
    podiumCompleteStage,
    totalStages,
  } = useMemo(() => {
    if (!currentResult) {
      return {
        maxShow: 0,
        outsideCount: 0,
        top3: [] as RankedStanding[],
        finalistsOrdered: [] as RankedStanding[],
        finalistsStage: 0,
        winnerStage: 0,
        podiumCompleteStage: 0,
        totalStages: 0,
      };
    }

    const desiredTopN = Math.max(1, currentResult.category.ceremony_top_n || 5);
    const maxS = Math.min(desiredTopN, currentResult.standings.length);
    const slice = currentResult.standings.slice(0, maxS);
    const t3 = slice.slice(0, Math.min(3, slice.length));
    const outCount = Math.max(0, slice.length - t3.length);

    // Ordem alfabética para os finalistas do Top 3 (não entrega quem é o 1º!)
    const fin = [...t3].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

    if (t3.length === 0) {
      return {
        maxShow: 0,
        outsideCount: 0,
        top3: [],
        finalistsOrdered: [],
        finalistsStage: 0,
        winnerStage: 0,
        podiumCompleteStage: 0,
        totalStages: 0,
      };
    }

    if (t3.length === 1) {
      return {
        maxShow: maxS,
        outsideCount: outCount,
        top3: t3,
        finalistsOrdered: fin,
        finalistsStage: outCount + 1,
        winnerStage: outCount + 1,
        podiumCompleteStage: outCount + 1,
        totalStages: outCount + 1,
      };
    }

    const finStage = outCount + 1;
    const winStage = outCount + 2;
    const podStage = outCount + 3;

    return {
      maxShow: maxS,
      outsideCount: outCount,
      top3: t3,
      finalistsOrdered: fin,
      finalistsStage: finStage,
      winnerStage: winStage,
      podiumCompleteStage: podStage,
      totalStages: podStage,
    };
  }, [currentResult]);

  const advanceStage = useCallback(() => {
    setStage((s) => Math.min(totalStages, s + 1));
  }, [totalStages]);

  const prevStage = useCallback(() => {
    setStage((s) => Math.max(0, s - 1));
  }, []);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, []);

  const playChampionSound = useCallback(
    (goalSoundUrl?: string | null) => {
      if (!soundEnabled) return;
      stopAudio();
      const src = resolveGoalSoundSrc(goalSoundUrl);
      const audio = new Audio(src);
      audio.volume = 0.85;
      audioRef.current = audio;
      audio.play().catch(() => {
        // Ignora bloqueio de autoplay caso o browser exija interação prévia
      });
    },
    [soundEnabled, stopAudio]
  );

  // Toca o som oficial do campeão automaticamente quando o 1º lugar é revelado!
  useEffect(() => {
    if (!showHallOfHonor && stage === winnerStage && winnerStage > 0 && top3[0]) {
      playChampionSound(top3[0].goal_sound_url);
    }
  }, [stage, winnerStage, showHallOfHonor, top3, playChampionSound]);

  useEffect(() => {
    return () => stopAudio();
  }, [stopAudio]);

  // Atalhos de teclado para o projetor (Espaço / → avança, ← volta)
  useEffect(() => {
    if (!unlocked || showHallOfHonor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowRight") {
        e.preventDefault();
        advanceStage();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        prevStage();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [unlocked, showHallOfHonor, advanceStage, prevStage]);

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
            <h1 className="font-oswald text-2xl font-bold uppercase tracking-wide gold-text">
              Cofre da Cerimônia
            </h1>
            <p className="text-xs text-[#94a3b8]">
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
              className="w-full rounded-xl border border-[#222e42] bg-[#0b1017] px-4 py-3 text-center font-mono text-xl tracking-[0.4em] text-amber-200 focus:border-[#3b82f6] focus:outline-none"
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
      <div className="min-h-screen flex items-center justify-center text-[#94a3b8]">
        Preparando cerimônia...
      </div>
    );
  }

  const isAuto = currentResult.category.kind === "auto_stat";
  const unit =
    currentResult.category.stat_metric === "goals"
      ? "gols"
      : currentResult.category.stat_metric === "assists"
      ? "assistências"
      : "pts";

  // Quantos fora do pódio (Nº..4º) já foram revelados
  const revealedOutsideCount = Math.min(stage, outsideCount);
  const outsideStandings = currentResult.standings
    .slice(3, maxShow)
    .slice(outsideCount - revealedOutsideCount);

  const showFinalistsOnly =
    stage === finalistsStage && finalistsStage < winnerStage;
  const showPodium = stage >= winnerStage && top3.length > 0;
  const showRunnersUp = stage >= podiumCompleteStage;

  const firstPlace = top3[0];
  const secondPlace = top3[1];
  const thirdPlace = top3[2];
  const runnersUpUnordered = [secondPlace, thirdPlace]
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  // Texto dinâmico do botão principal
  let nextButtonLabel = "Cerimônia Concluída!";
  if (stage < outsideCount) {
    const nextRank = maxShow - stage;
    nextButtonLabel = `Revelar ${nextRank}º Lugar`;
  } else if (stage === outsideCount && top3.length >= 2) {
    nextButtonLabel = `Revelar os ${top3.length} Finalistas (Top ${top3.length})`;
  } else if (stage === finalistsStage && finalistsStage < winnerStage) {
    nextButtonLabel = "Revelar o 1º Lugar!";
  } else if (stage === winnerStage && winnerStage < podiumCompleteStage) {
    nextButtonLabel = "Revelar 2º e 3º Lugares";
  } else if (stage === 0 && top3.length === 1) {
    nextButtonLabel = "Revelar o 1º Lugar!";
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#070b11]">
      {/* Barra de controle discreta */}
      <header className="border-b border-[#222e42] bg-[#121824]/95 px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] px-3 py-1.5 text-xs text-[#94a3b8] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Admin
            </Link>
            <div className="text-xs text-[#94a3b8]">
              <span className="font-bold text-amber-300">{data.edition.title}</span> •{" "}
              {data.voterStats.voted}/{data.voterStats.total} votos computados
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                if (soundEnabled) stopAudio();
                setSoundEnabled((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                soundEnabled
                  ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                  : "border-[#222e42] bg-[#182232] text-zinc-400"
              }`}
              title="Ligar/desligar som do campeão"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" /> Som On
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" /> Mudo
                </>
              )}
            </button>

            <a
              href="/api/admin/ceremony/export?mode=anonymized"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] bg-[#182232] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#3b82f6]"
              title="Baixar CSV com votos anonimizados"
            >
              <Download className="h-3.5 w-3.5" /> CSV Anônimo
            </a>

            <a
              href="/api/admin/ceremony/export?mode=full"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] bg-[#182232] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-amber-400/50"
              title="Baixar CSV completo com nomes (para auditoria)"
            >
              <Download className="h-3.5 w-3.5" /> CSV Completo
            </a>

            <button
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] bg-[#182232] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#3b82f6]"
              title="Alternar tela cheia"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" /> Sair Tela Cheia
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" /> Tela Cheia
                </>
              )}
            </button>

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

      {/* Seletor de Categorias + Quadro de Honra */}
      <div className="border-b border-[#222e42]/70 bg-[#0b1017]/90 px-4 py-3">
        <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto">
          {data.results.map((r, idx) => (
            <button
              key={r.category.id}
              onClick={() => {
                stopAudio();
                setShowHallOfHonor(false);
                setSelectedCatIdx(idx);
                setStage(0);
              }}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                !showHallOfHonor && idx === selectedCatIdx
                  ? "bg-amber-400 text-zinc-950"
                  : "bg-[#121824] text-[#94a3b8] hover:text-white border border-[#222e42]"
              }`}
            >
              {r.category.name}
            </button>
          ))}
          <button
            onClick={() => {
              stopAudio();
              setShowHallOfHonor(true);
            }}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
              showHallOfHonor
                ? "bg-gradient-to-r from-amber-300 to-amber-500 text-zinc-950"
                : "bg-[#182232] text-amber-300 border border-amber-400/35 hover:bg-amber-400/15"
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            Quadro de Honra
          </button>
        </div>
      </div>

      {/* Palco Principal (Telão / Projetor) */}
      {showHallOfHonor ? (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-10 gap-8 animate-pop-in">
          <div className="text-center space-y-2.5">
            <div className="flex justify-center items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/images/logo.png"
                alt="SocietyFC"
                className="h-14 w-14 rounded-full ring-2 ring-[#2563eb]/50"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/badges/bola_de_ouro.png"
                alt="Ballon d'Or"
                className="h-14 w-14 object-contain drop-shadow-[0_0_16px_rgba(212,175,55,0.45)]"
              />
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1 text-xs font-bold uppercase tracking-[0.25em] text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              Campeões Oficiais • {data.edition.group_name}
            </div>
            <h1 className="font-oswald text-4xl sm:text-6xl font-bold uppercase tracking-wide gold-text">
              Quadro de Honra {data.edition.season_name}
            </h1>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
            {data.results.map((r, idx) => {
              const champ = r.standings[0];
              const isMain = r.category.slug === "ballon-dor";
              const catUnit =
                r.category.stat_metric === "goals"
                  ? "gols"
                  : r.category.stat_metric === "assists"
                  ? "assists"
                  : "pts";
              return (
                <div
                  key={r.category.id}
                  style={{ animationDelay: `${idx * 70}ms` }}
                  className={`animate-pop-in rounded-3xl p-5 flex items-center gap-4 border ${
                    isMain
                      ? "sm:col-span-2 lg:col-span-3 sfc-gala-card border-amber-300/75 justify-center py-7"
                      : "gold-card border-[#222e42]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getCategoryBadgeSrc(r.category.slug)}
                    alt={r.category.name}
                    className={`${isMain ? "h-16 w-16" : "h-11 w-11"} shrink-0 object-contain`}
                  />
                  {champ ? (
                    <>
                      <PlayerAvatar
                        name={champ.name}
                        icon={champ.icon}
                        size={isMain ? "xl" : "md"}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                          {r.category.name}
                        </div>
                        <div
                          className={`font-oswald font-bold text-white truncate ${
                            isMain ? "text-3xl sm:text-4xl gold-text" : "text-xl"
                          }`}
                        >
                          {champ.name}
                        </div>
                        <div className="text-xs text-[#94a3b8]">
                          {champ.points} {catUnit} • {champ.stats.goals}G / {champ.stats.assists}A
                        </div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <div className="text-xs font-bold uppercase text-amber-300">
                        {r.category.name}
                      </div>
                      <div className="text-xs text-zinc-500">Sem vencedor ainda</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </main>
      ) : (
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-between px-4 py-8 gap-8">
        <div className="text-center space-y-2.5">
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
            {isAuto
              ? `Top ${maxShow} • Estatística Oficial`
              : `Top ${maxShow} • Votação Oficial`}
          </div>
          <h1 className="font-oswald text-4xl sm:text-6xl font-bold uppercase tracking-wide gold-text">
            {currentResult.category.name}
          </h1>
        </div>

        {/* Área do Palco */}
        <div className="w-full space-y-6">
          {maxShow === 0 ? (
            <div className="gold-card rounded-3xl p-12 text-center text-[#94a3b8]">
              Ainda não há votos ou estatísticas registradas para esta categoria.
            </div>
          ) : stage === 0 ? (
            <div className="sfc-gala-card rounded-3xl p-14 text-center space-y-4 animate-pop-in">
              <Trophy className="mx-auto h-16 w-16 text-amber-400/70" />
              <p className="font-oswald text-2xl uppercase tracking-wide text-zinc-100">
                Pronto para revelar o Top {maxShow}?
              </p>
              <p className="text-xs text-[#94a3b8]">
                Pressione{" "}
                <kbd className="rounded bg-[#182232] border border-[#222e42] px-2 py-0.5 font-mono text-zinc-200">
                  Espaço
                </kbd>{" "}
                ou{" "}
                <kbd className="rounded bg-[#182232] border border-[#222e42] px-2 py-0.5 font-mono text-zinc-200">
                  →
                </kbd>{" "}
                para avançar a apresentação.
              </p>
            </div>
          ) : (
            <>
              {/* FASE 2: OS 3 FINALISTAS DO TOP 3 (SEM ORDEM AINDA!) */}
              {showFinalistsOnly && (
                <div className="space-y-4 animate-pop-in">
                  <div className="text-center">
                    <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/45 bg-amber-400/15 px-5 py-1.5 font-oswald text-sm font-bold uppercase tracking-[0.25em] text-amber-300">
                      <Sparkles className="h-4 w-4" />
                      Finalistas do Top {finalistsOrdered.length} (Ordem Alfabética)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {finalistsOrdered.map((s, idx) => (
                      <div
                        key={s.player_id}
                        style={{ animationDelay: `${idx * 120}ms` }}
                        className="sfc-gala-card animate-pop-in rounded-3xl p-6 text-center flex flex-col items-center gap-4 border-amber-400/40"
                      >
                        <span className="rounded-full bg-[#2563eb]/20 border border-[#3b82f6]/40 px-3 py-1 font-oswald text-xs font-bold uppercase tracking-widest text-[#60a5fa]">
                          Finalista Top 3
                        </span>
                        <PlayerAvatar name={s.name} icon={s.icon} size="xl" />
                        <div>
                          <div className="font-oswald text-2xl sm:text-3xl font-bold text-white">
                            {s.name}
                          </div>
                          <div className="text-xs text-[#94a3b8] mt-1">
                            {s.stats.season_games}J • {s.stats.goals}G • {s.stats.assists}A
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* FASE 3 & 4: PÓDIO (1º LUGAR PRIMEIRO -> DEPOIS 2º E 3º) */}
              {showPodium && firstPlace && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                    {/* Degrau Esquerdo: 2º Lugar */}
                    {secondPlace && (
                      <div
                        className={`order-2 sm:order-1 rounded-3xl border p-6 text-center flex flex-col items-center gap-3 transition-all duration-500 ${
                          showRunnersUp
                            ? "animate-podium-rise bg-gradient-to-b from-[#1e2b40] to-[#121824] border-[#94a3b8]/60 sm:min-h-[300px] justify-center"
                            : "bg-[#121824]/60 border-dashed border-[#222e42] sm:min-h-[250px] justify-center opacity-80"
                        }`}
                      >
                        {showRunnersUp ? (
                          <>
                            <div className="flex items-center gap-2">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={getMedalSrc(2)!}
                                alt="2º Lugar"
                                className="h-9 w-9 object-contain"
                              />
                              <span className="font-oswald text-base font-bold uppercase tracking-wider text-zinc-200">
                                2º Lugar
                              </span>
                            </div>
                            <PlayerAvatar
                              name={secondPlace.name}
                              icon={secondPlace.icon}
                              size="lg"
                            />
                            <div>
                              <div className="font-oswald text-2xl font-bold text-white">
                                {secondPlace.name}
                              </div>
                              <div className="font-oswald text-3xl font-bold text-zinc-200 mt-1">
                                {secondPlace.points}{" "}
                                <span className="text-xs uppercase text-[#94a3b8]">
                                  {unit}
                                </span>
                              </div>
                              <div className="text-xs text-[#94a3b8] mt-1">
                                {secondPlace.stats.season_games}J • {secondPlace.stats.goals}G •{" "}
                                {secondPlace.stats.assists}A
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="space-y-2 py-4">
                            <div className="font-oswald text-3xl font-bold text-zinc-500">
                              2º?
                            </div>
                            <div className="text-xs text-[#94a3b8]">
                              {runnersUpUnordered.map((r) => r.name).join(" ou ")}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Degrau Central: 1º Lugar (Campeão!) */}
                    <div className="order-1 sm:order-2 sfc-gala-card animate-podium-rise animate-winner-glow rounded-3xl border-amber-300/80 p-7 sm:py-10 text-center flex flex-col items-center gap-4 sm:min-h-[360px] justify-center">
                      <div className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-1 font-oswald text-xs font-bold uppercase tracking-[0.2em] text-zinc-950">
                        <Crown className="h-3.5 w-3.5" />
                        Campeão • 1º Lugar
                      </div>
                      <div className="relative">
                        <PlayerAvatar
                          name={firstPlace.name}
                          icon={firstPlace.icon}
                          size="xl"
                        />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getMedalSrc(1)!}
                          alt="1º Lugar"
                          className="h-10 w-10 object-contain absolute -bottom-2 -right-2 drop-shadow-lg"
                        />
                      </div>
                      <div>
                        <div className="font-oswald text-3xl sm:text-4xl font-bold uppercase tracking-wide gold-text">
                          {firstPlace.name}
                        </div>
                        <div className="font-oswald text-4xl sm:text-5xl font-bold text-amber-300 mt-1">
                          {firstPlace.points}{" "}
                          <span className="text-sm uppercase text-amber-200/80">
                            {unit}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm text-zinc-300 mt-2">
                          {firstPlace.stats.season_games}J • {firstPlace.stats.goals}G •{" "}
                          {firstPlace.stats.assists}A
                          {!isAuto && firstPlace.first_place_votes > 0
                            ? ` • ${firstPlace.first_place_votes}x em 1º`
                            : ""}
                        </div>
                        <button
                          type="button"
                          onClick={() => playChampionSound(firstPlace.goal_sound_url)}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-3.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/20"
                        >
                          <Volume2 className="h-3.5 w-3.5" /> Tocar som do campeão
                        </button>
                      </div>
                    </div>

                    {/* Degrau Direito: 3º Lugar */}
                    {thirdPlace && (
                      <div
                        className={`order-3 rounded-3xl border p-6 text-center flex flex-col items-center gap-3 transition-all duration-500 ${
                          showRunnersUp
                            ? "animate-podium-rise bg-gradient-to-b from-[#2a1f19] to-[#121824] border-[#c98a55]/60 sm:min-h-[260px] justify-center"
                            : "bg-[#121824]/60 border-dashed border-[#222e42] sm:min-h-[220px] justify-center opacity-80"
                        }`}
                      >
                        {showRunnersUp ? (
                          <>
                            <div className="flex items-center gap-2">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={getMedalSrc(3)!}
                                alt="3º Lugar"
                                className="h-9 w-9 object-contain"
                              />
                              <span className="font-oswald text-base font-bold uppercase tracking-wider text-amber-200/90">
                                3º Lugar
                              </span>
                            </div>
                            <PlayerAvatar
                              name={thirdPlace.name}
                              icon={thirdPlace.icon}
                              size="lg"
                            />
                            <div>
                              <div className="font-oswald text-2xl font-bold text-white">
                                {thirdPlace.name}
                              </div>
                              <div className="font-oswald text-3xl font-bold text-amber-200 mt-1">
                                {thirdPlace.points}{" "}
                                <span className="text-xs uppercase text-[#94a3b8]">
                                  {unit}
                                </span>
                              </div>
                              <div className="text-xs text-[#94a3b8] mt-1">
                                {thirdPlace.stats.season_games}J • {thirdPlace.stats.goals}G •{" "}
                                {thirdPlace.stats.assists}A
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="space-y-2 py-4">
                            <div className="font-oswald text-3xl font-bold text-zinc-500">
                              3º?
                            </div>
                            <div className="text-xs text-[#94a3b8]">
                              {runnersUpUnordered.map((r) => r.name).join(" ou ")}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* FASE 1: COLOCADOS FORA DO PÓDIO (4º ATÉ Nº) */}
              {outsideStandings.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-[#64748b]">
                    Classificação {outsideStandings[0]?.rank}º ao {maxShow}º
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {outsideStandings.map((s) => (
                      <div
                        key={s.player_id}
                        className="animate-fade-in-up rounded-2xl border border-[#222e42] bg-[#121824]/90 px-5 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#182232] border border-[#222e42] font-oswald text-lg font-bold text-amber-300">
                            {s.rank}º
                          </div>
                          <PlayerAvatar name={s.name} icon={s.icon} size="sm" />
                          <div className="min-w-0">
                            <div className="font-oswald text-lg font-bold text-white truncate">
                              {s.name}
                            </div>
                            <div className="text-[11px] text-[#94a3b8]">
                              {s.stats.season_games}J • {s.stats.goals}G • {s.stats.assists}A
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-oswald text-xl font-bold text-amber-200">
                            {s.points}
                          </div>
                          <div className="text-[10px] uppercase tracking-widest text-[#64748b]">
                            {unit}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Controles do Apresentador */}
        <div className="flex flex-wrap items-center justify-center gap-3 pb-4">
          <button
            onClick={() => setStage(0)}
            disabled={stage === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] px-4 py-3 text-xs font-semibold text-zinc-300 hover:bg-[#182232] disabled:opacity-30"
          >
            <EyeOff className="h-4 w-4" /> Reiniciar
          </button>

          <button
            onClick={prevStage}
            disabled={stage === 0}
            className="inline-flex items-center gap-1 rounded-full border border-[#222e42] px-4 py-3 text-xs font-semibold text-zinc-300 hover:bg-[#182232] disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" /> Voltar
          </button>

          <button
            onClick={advanceStage}
            disabled={stage >= totalStages || totalStages === 0}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 px-8 py-3.5 text-sm font-black text-zinc-950 shadow-xl shadow-amber-500/25 hover:brightness-110 transition disabled:opacity-40"
          >
            <Eye className="h-4 w-4" />
            {nextButtonLabel}
          </button>

          <button
            onClick={() => setStage(totalStages)}
            disabled={stage >= totalStages || totalStages === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 px-4 py-3 text-xs font-semibold text-amber-200 hover:bg-amber-400/10 disabled:opacity-30"
          >
            Revelar tudo
          </button>
        </div>
      </main>
      )}
    </div>
  );
}
