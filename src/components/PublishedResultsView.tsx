"use client";

import { Award, Crown, Sparkles, Trophy } from "lucide-react";
import { getCategoryBadgeSrc, getMedalSrc } from "@/lib/assets";
import type { CategoryResult, Edition } from "@/lib/types";
import { PlayerAvatar } from "./PlayerAvatar";

interface PublishedResultsViewProps {
  edition: Edition;
  results: CategoryResult[];
  editions: Array<{ slug: string; title: string; season_name: string; status: string }>;
  onSelectEdition?: (slug: string) => void;
}

export function PublishedResultsView({
  edition,
  results,
  editions,
  onSelectEdition,
}: PublishedResultsViewProps) {
  const ballon = results.find((r) => r.category.slug === "ballon-dor") ?? results[0];
  const others = results.filter((r) => r.category.id !== ballon?.category.id);

  const publishedEditions = editions.filter((e) => e.status === "published");

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-12">
      {/* Header Oficial */}
      <section className="text-center space-y-4">
        <div className="flex justify-center items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/images/logo.png"
            alt={edition.group_name}
            className="h-16 w-16 rounded-full ring-2 ring-[#2563eb]/50 shadow-xl"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/badges/bola_de_ouro.png"
            alt="Ballon d'Or"
            className="h-16 w-16 object-contain drop-shadow-[0_0_18px_rgba(212,175,55,0.45)]"
          />
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#3b82f6]/40 bg-[#2563eb]/15 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#60a5fa]">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          Resultados Oficiais • {edition.group_name}
        </div>
        <h1 className="font-oswald text-4xl sm:text-6xl font-bold uppercase tracking-wide gold-text">
          {edition.title}
        </h1>
        <p className="mx-auto max-w-2xl text-sm sm:text-base text-zinc-400">
          {edition.subtitle || `Hall da Fama oficial da temporada ${edition.season_name}.`}
        </p>

        {publishedEditions.length > 1 && onSelectEdition && (
          <div className="flex justify-center gap-2 pt-2">
            {publishedEditions.map((ed) => (
              <button
                key={ed.slug}
                onClick={() => onSelectEdition(ed.slug)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  ed.slug === edition.slug
                    ? "bg-amber-400 text-zinc-950"
                    : "border border-zinc-700 text-zinc-300 hover:border-amber-400/50"
                }`}
              >
                {ed.season_name}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Destaque Principal: Ballon d'Or */}
      {ballon && ballon.standings.length > 0 && (
        <section className="sfc-gala-card rounded-3xl p-6 sm:p-10 shadow-2xl space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[#222e42] pb-5">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getCategoryBadgeSrc(ballon.category.slug)}
                alt={ballon.category.name}
                className="h-12 w-12 object-contain"
              />
              <div>
                <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-[0.2em]">
                  <Crown className="h-4 w-4" />
                  Prêmio Principal
                </div>
                <h2 className="font-oswald text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white mt-0.5">
                  {ballon.category.name}
                </h2>
              </div>
            </div>
            <div className="text-xs text-[#94a3b8]">
              {ballon.total_voters} eleitor(es) • Pontuação France Football
            </div>
          </div>

          {/* Pódio Top 3 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            {[ballon.standings[1], ballon.standings[0], ballon.standings[2]]
              .filter(Boolean)
              .map((s) => {
                const isFirst = s.rank === 1;
                const isSecond = s.rank === 2;
                const medalSrc = getMedalSrc(s.rank);
                return (
                  <div
                    key={s.player_id}
                    className={`rounded-2xl p-6 text-center flex flex-col items-center gap-3 border transition ${
                      isFirst
                        ? "order-first sm:order-none bg-gradient-to-b from-amber-500/20 via-[#121824] to-[#0b1017] border-amber-400/55 sm:py-9 shadow-xl shadow-amber-500/10"
                        : isSecond
                        ? "bg-[#121824]/90 border-[#94a3b8]/40"
                        : "bg-[#121824]/80 border-[#c98a55]/40"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {medalSrc && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={medalSrc} alt={`${s.rank}º`} className="h-7 w-7 object-contain" />
                      )}
                      <span className="font-oswald text-sm font-bold uppercase tracking-wider text-amber-200">
                        {s.rank}º Lugar
                      </span>
                    </div>
                    <PlayerAvatar name={s.name} icon={s.icon} size={isFirst ? "xl" : "lg"} />
                    <div>
                      <div className={`font-oswald font-bold tracking-wide ${isFirst ? "text-2xl text-amber-200" : "text-xl text-white"}`}>
                        {s.name}
                      </div>
                      <div className="font-oswald text-3xl font-bold gold-text mt-0.5">
                        {s.points} PTS
                      </div>
                      <div className="text-[11px] text-[#94a3b8] mt-1">
                        {s.first_place_votes}x em 1º • {s.stats.goals}G / {s.stats.assists}A ({s.stats.season_games}J)
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Classificação Completa Top 10+ */}
          {ballon.standings.length > 3 && (
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400 mb-3">
                Classificação Completa
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {ballon.standings.slice(3, 15).map((s) => (
                  <div
                    key={s.player_id}
                    className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-center font-mono text-sm font-bold text-amber-400/80">
                        #{s.rank}
                      </span>
                      <PlayerAvatar name={s.name} icon={s.icon} size="sm" />
                      <div className="truncate">
                        <div className="text-sm font-semibold text-zinc-100 truncate">
                          {s.name}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {s.stats.goals}G • {s.stats.assists}A • {s.stats.season_games}J
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 pl-3">
                      <div className="text-sm font-bold text-amber-300">{s.points} pts</div>
                      {s.first_place_votes > 0 && (
                        <div className="text-[10px] text-zinc-500">{s.first_place_votes}x 1º</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Demais Categorias */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {others.map((res) => {
          const isAuto = res.category.kind === "auto_stat";
          const unit =
            res.category.stat_metric === "goals"
              ? "gols"
              : res.category.stat_metric === "assists"
              ? "assistências"
              : "pts";

          return (
            <div
              key={res.category.id}
              className="gold-card rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-3 border-b border-[#222e42] pb-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getCategoryBadgeSrc(res.category.slug)}
                  alt={res.category.name}
                  className="h-11 w-11 object-contain"
                />
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-[#60a5fa]">
                    {isAuto ? <Award className="h-3.5 w-3.5" /> : <Trophy className="h-3.5 w-3.5" />}
                    {isAuto ? "Estatística Absoluta" : "Votação Oficial"}
                  </div>
                  <h3 className="font-oswald text-xl font-bold tracking-wide text-white mt-0.5">
                    {res.category.name}
                  </h3>
                </div>
              </div>

              {res.standings.length === 0 ? (
                <p className="text-sm text-zinc-500">Sem registros nesta categoria.</p>
              ) : (
                <div className="space-y-2.5">
                  {res.standings.slice(0, 5).map((s) => (
                    <div
                      key={s.player_id}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 ${
                        s.rank === 1
                          ? "bg-amber-400/15 border border-amber-400/35"
                          : "bg-zinc-900/60 border border-zinc-800/80"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-6 text-center font-mono text-sm font-bold ${
                            s.rank === 1 ? "text-amber-300" : "text-zinc-500"
                          }`}
                        >
                          {s.rank}º
                        </span>
                        <PlayerAvatar name={s.name} icon={s.icon} size="sm" />
                        <div className="truncate">
                          <div
                            className={`text-sm font-semibold truncate ${
                              s.rank === 1 ? "text-amber-100" : "text-zinc-200"
                            }`}
                          >
                            {s.name}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {s.stats.season_games}J • {s.stats.goals}G • {s.stats.assists}A
                          </div>
                        </div>
                      </div>
                      <div className="font-mono text-sm font-bold text-amber-300 shrink-0 pl-2">
                        {s.points} {unit}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
