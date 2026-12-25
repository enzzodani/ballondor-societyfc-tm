"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpDown, BarChart3, Search, Shield, Trophy, Vote } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { getRatingPillClass } from "@/lib/assets";
import type { PlayerSnapshot } from "@/lib/types";

type SortKey =
  | "ga"
  | "goals"
  | "assists"
  | "season_games"
  | "season_sessions"
  | "wins"
  | "winrate"
  | "gk_games"
  | "clean_sheets"
  | "rating";

export default function StatsPage() {
  const [players, setPlayers] = useState<PlayerSnapshot[]>([]);
  const [seasonName, setSeasonName] = useState("2026.2");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("ga");

  useEffect(() => {
    fetch("/api/public/stats", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setPlayers(d.players ?? []);
        if (d.edition?.season_name) setSeasonName(d.edition.season_name);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? players.filter((p) => p.name.toLowerCase().includes(q))
      : [...players];

    list.sort((a, b) => {
      const val = (p: PlayerSnapshot): number => {
        switch (sortBy) {
          case "ga":
            return p.goals + p.assists;
          case "goals":
            return p.goals;
          case "assists":
            return p.assists;
          case "season_games":
            return p.season_games;
          case "season_sessions":
            return p.season_sessions;
          case "wins":
            return p.wins;
          case "winrate":
            return p.season_games > 0 ? p.wins / p.season_games : 0;
          case "gk_games":
            return p.gk_games;
          case "clean_sheets":
            return p.clean_sheets;
          case "rating":
            return p.rating;
        }
      };
      const diff = val(b) - val(a);
      if (diff !== 0) return diff;
      return b.season_games - a.season_games;
    });
    return list;
  }, [players, query, sortBy]);

  const sortOptions: Array<{ key: SortKey; label: string }> = [
    { key: "ga", label: "Gols + Assists" },
    { key: "goals", label: "Gols" },
    { key: "assists", label: "Assistências" },
    { key: "wins", label: "Vitórias" },
    { key: "winrate", label: "% Vitórias" },
    { key: "season_sessions", label: "Peladas" },
    { key: "season_games", label: "Jogos" },
    { key: "gk_games", label: "Jogos no Gol" },
    { key: "clean_sheets", label: "Clean Sheets" },
    { key: "rating", label: "Rating" },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.2em] text-amber-400">
              <BarChart3 className="h-3.5 w-3.5" />
              Dados oficiais do App-fut
            </div>
            <h1 className="text-3xl sm:text-4xl font-black gold-text mt-1">
              Estatísticas {seasonName}
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Consulte os números da temporada antes de montar o seu Top 10 do Ballon d&apos;Or e os pódios das categorias.
            </p>
          </div>
          <Link
            href="/votar"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-amber-400 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-amber-300 transition shrink-0"
          >
            <Vote className="h-4 w-4" />
            Ir para Votação
          </Link>
        </div>

        {/* Filtros */}
        <div className="gold-card rounded-2xl p-4 space-y-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar jogador por nome..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="flex items-center gap-1 text-xs text-zinc-500 mr-1 shrink-0">
              <ArrowUpDown className="h-3.5 w-3.5" /> Ordenar:
            </span>
            {sortOptions.map((opt) => (
              <button
                key={opt.key}
                onClick={() => setSortBy(opt.key)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                  sortBy === opt.key
                    ? "bg-amber-400 text-zinc-950 font-bold"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-100 border border-zinc-800"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lista */}
        {loading ? (
          <div className="py-16 text-center text-zinc-400">Carregando estatísticas...</div>
        ) : (
          <div className="gold-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-3 w-10">#</th>
                    <th className="px-4 py-3">Jogador</th>
                    <th className="px-3 py-3 text-center">Peladas</th>
                    <th className="px-3 py-3 text-center">Jogos</th>
                    <th className="px-3 py-3 text-center text-amber-300">Gols</th>
                    <th className="px-3 py-3 text-center text-amber-300">Assists</th>
                    <th className="px-3 py-3 text-center">G+A</th>
                    <th className="px-3 py-3 text-center">Vitórias</th>
                    <th className="px-3 py-3 text-center" title="Jogos como Goleiro">
                      <span className="inline-flex items-center gap-1">
                        <Shield className="h-3 w-3" /> Gol
                      </span>
                    </th>
                    <th className="px-3 py-3 text-center" title="Jogos sem sofrer gol como goleiro">
                      CS
                    </th>
                    <th className="px-3 py-3 text-center">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {filtered.map((p, idx) => {
                    const winRate =
                      p.season_games > 0
                        ? Math.round((p.wins / p.season_games) * 100)
                        : 0;
                    return (
                      <tr
                        key={p.player_id}
                        className="hover:bg-amber-400/5 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-xs text-zinc-500">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <PlayerAvatar name={p.name} icon={p.icon} size="sm" />
                            <div>
                              <div className="font-semibold text-zinc-100">{p.name}</div>
                              {p.prior_games === 0 && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                                  <Trophy className="h-2.5 w-2.5" /> Estreante na 2026.2
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-zinc-300">
                          {p.season_sessions}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-zinc-300">
                          {p.season_games}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-amber-300">
                          {p.goals}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-amber-200">
                          {p.assists}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-semibold text-zinc-100">
                          {p.goals + p.assists}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-zinc-300">
                          {p.wins}{" "}
                          <span className="text-[11px] text-zinc-500">({winRate}%)</span>
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-zinc-400">
                          {p.gk_games}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-zinc-400">
                          {p.clean_sheets}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <span
                            className={`inline-block min-w-[42px] rounded-md px-2 py-0.5 font-oswald text-xs font-bold ${getRatingPillClass(
                              p.rating
                            )}`}
                          >
                            {p.rating.toFixed(1)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
