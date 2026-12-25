"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  KeyRound,
  Search,
  ShieldAlert,
  Trash2,
  Trophy,
  Vote,
} from "lucide-react";
import { Countdown } from "@/components/Countdown";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { getCategoryBadgeSrc } from "@/lib/assets";
import type { Category, Edition, PlayerSnapshot } from "@/lib/types";

interface VotableCategory extends Category {
  required_picks: number;
  candidates: PlayerSnapshot[];
}

interface LookupResponse {
  edition: Edition;
  voter: {
    id: string;
    player_id: string;
    player_name: string;
    has_voted: boolean;
    voted_at: string | null;
  };
  isOpen: boolean;
  serverNow: string;
  categories: VotableCategory[];
  existingVotes: Record<string, string[]>;
}

interface VotingSectionProps {
  initialCode?: string;
  autoSubmitInitialCode?: boolean;
}

export function VotingSection({
  initialCode = "",
  autoSubmitInitialCode = false,
}: VotingSectionProps) {
  const [codeInput, setCodeInput] = useState(initialCode.toUpperCase());
  const [activeCode, setActiveCode] = useState("");
  const [lookup, setLookup] = useState<LookupResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [stepIndex, setStepIndex] = useState(0);
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode.toUpperCase());
    }
  }, [initialCode]);

  const handleLookup = useCallback(async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) {
      setError("Digite seu código pessoal.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/vote/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Código inválido.");
        return;
      }
      const data = json as LookupResponse;
      setLookup(data);
      setActiveCode(clean);
      setPicks(data.existingVotes ?? {});
      setStepIndex(0);
      setSubmittedAt(null);
    } catch {
      setError("Erro de conexão ao validar código.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (autoSubmitInitialCode && initialCode) {
      handleLookup(initialCode);
    }
  }, [autoSubmitInitialCode, initialCode, handleLookup]);

  const activeCategories = useMemo(
    () => (lookup?.categories ?? []).filter((c) => c.candidates.length > 0),
    [lookup]
  );

  const isReviewStep = lookup !== null && stepIndex >= activeCategories.length;
  const currentCategory = !isReviewStep ? activeCategories[stepIndex] : null;
  const currentPicks = currentCategory ? picks[currentCategory.id] ?? [] : [];

  const candidateMap = useMemo(() => {
    const map = new Map<string, PlayerSnapshot>();
    for (const c of activeCategories) {
      for (const p of c.candidates) {
        map.set(p.player_id, p);
      }
    }
    return map;
  }, [activeCategories]);

  const filteredCandidates = useMemo(() => {
    if (!currentCategory) return [];
    const q = search.trim().toLowerCase();
    return currentCategory.candidates.filter((p) => {
      if (currentPicks.includes(p.player_id)) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q);
    });
  }, [currentCategory, currentPicks, search]);

  const addPick = (playerId: string) => {
    if (!currentCategory) return;
    if (currentPicks.length >= currentCategory.required_picks) return;
    if (currentPicks.includes(playerId)) return;
    setPicks((prev) => ({
      ...prev,
      [currentCategory.id]: [...(prev[currentCategory.id] ?? []), playerId],
    }));
  };

  const removePick = (playerId: string) => {
    if (!currentCategory) return;
    setPicks((prev) => ({
      ...prev,
      [currentCategory.id]: (prev[currentCategory.id] ?? []).filter(
        (id) => id !== playerId
      ),
    }));
  };

  const movePick = (idx: number, dir: -1 | 1) => {
    if (!currentCategory) return;
    const target = idx + dir;
    if (target < 0 || target >= currentPicks.length) return;
    const next = [...currentPicks];
    [next[idx], next[target]] = [next[target], next[idx]];
    setPicks((prev) => ({ ...prev, [currentCategory.id]: next }));
  };

  const allComplete = useMemo(() => {
    return activeCategories.every(
      (cat) => (picks[cat.id]?.length ?? 0) === cat.required_picks
    );
  }, [activeCategories, picks]);

  const handleSubmit = async () => {
    if (!lookup || !allComplete) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/vote/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: activeCode, votes: picks }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Não foi possível salvar seu voto.");
        return;
      }
      setSubmittedAt(json.votedAt ?? new Date().toISOString());
    } catch {
      setError("Erro de conexão ao enviar voto.");
    } finally {
      setSubmitting(false);
    }
  };

  // Tela 1: Entrada com Código Pessoal (já preenchido se veio pelo link)
  if (!lookup) {
    return (
      <div className="sfc-gala-card rounded-3xl p-6 sm:p-10 max-w-2xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center items-center gap-3 mb-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/images/logo.png"
              alt="SocietyFC"
              className="h-11 w-11 rounded-full ring-2 ring-[#2563eb]/50"
            />
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300">
              <KeyRound className="h-5 w-5" />
            </div>
          </div>
          <h2 className="font-oswald text-2xl sm:text-3xl font-bold uppercase tracking-wide gold-text">
            Cédula de Votação
          </h2>
          <p className="text-xs sm:text-sm text-[#94a3b8]">
            {initialCode
              ? "Seu código pessoal já está preenchido abaixo. Clique em Votar para abrir as categorias (as estatísticas ficam logo abaixo para consulta!)."
              : "Digite o código pessoal que você recebeu no WhatsApp. Seu voto é secreto e editável até o fim do prazo."}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLookup(codeInput);
          }}
          className="space-y-4 max-w-md mx-auto"
        >
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#94a3b8] mb-1.5 text-center">
              Código Pessoal
            </label>
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="Ex: SFC-8K4P-2M9Q"
              className="w-full rounded-xl border border-[#222e42] bg-[#0b1017] px-4 py-3 text-center font-mono text-lg tracking-widest text-amber-200 placeholder:text-zinc-600 focus:border-[#3b82f6] focus:outline-none"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/20 hover:brightness-110 transition disabled:opacity-50"
          >
            <Vote className="h-4 w-4" />
            {loading ? "Validando código..." : "Abrir Votação"}
          </button>
        </form>
      </div>
    );
  }

  // Tela de confirmação após envio
  if (submittedAt) {
    return (
      <div className="sfc-gala-card rounded-3xl p-8 max-w-xl mx-auto text-center space-y-5 animate-fade-in-up">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h2 className="font-oswald text-3xl font-bold uppercase tracking-wide gold-text">
          Voto Registrado!
        </h2>
        <p className="text-sm text-zinc-300">
          Valeu, <strong>{lookup.voter.player_name}</strong>! Seus votos foram salvos com segurança e ficarão secretos até a cerimônia presencial.
        </p>
        <p className="text-xs text-[#94a3b8]">
          Mudou de ideia? Você pode editar seu voto com o código{" "}
          <span className="font-mono text-amber-300">{activeCode}</span> até o fim do countdown.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setSubmittedAt(null);
              setStepIndex(0);
            }}
            className="rounded-full border border-amber-400/40 px-6 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-400/10 transition"
          >
            Revisar / Editar Voto
          </button>
        </div>
      </div>
    );
  }

  // Votação encerrada
  if (!lookup.isOpen) {
    return (
      <div className="gold-card rounded-3xl p-8 max-w-xl mx-auto text-center space-y-4">
        <Trophy className="mx-auto h-10 w-10 text-amber-400" />
        <h2 className="font-oswald text-2xl font-bold uppercase text-white">
          Votação Encerrada
        </h2>
        <p className="text-sm text-[#94a3b8]">
          Olá, {lookup.voter.player_name}. O prazo da edição{" "}
          <strong>{lookup.edition.title}</strong> já terminou.
          {lookup.voter.has_voted
            ? " Seu voto foi contabilizado com sucesso!"
            : " Não registramos voto para o seu código antes do encerramento."}
        </p>
      </div>
    );
  }

  // Tela 2: Wizard de Votação (com stats logo abaixo na página!)
  return (
    <div className="space-y-5">
      {/* Cabeçalho do Eleitor */}
      <div className="gold-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#94a3b8]">Votando como</div>
          <div className="flex items-center gap-2">
            <span className="font-oswald text-xl font-bold tracking-wide text-amber-200">
              {lookup.voter.player_name}
            </span>
            {lookup.voter.has_voted && (
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                Editando voto salvo
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Countdown
            targetIso={lookup.edition.voting_ends_at}
            serverNowIso={lookup.serverNow}
            compact
          />
          <button
            type="button"
            onClick={() => {
              setLookup(null);
              setActiveCode("");
            }}
            className="text-xs text-[#94a3b8] hover:text-white underline"
          >
            Trocar código
          </button>
        </div>
      </div>

      {/* Aviso anti-autovoto */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#3b82f6]/25 bg-[#2563eb]/10 px-4 py-2.5 text-xs text-[#93c5fd]">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#60a5fa]" />
          <span>
            Seu próprio nome foi removido automaticamente (autovoto proibido). Role para baixo a qualquer momento para consultar as estatísticas sem perder seus votos!
          </span>
        </div>
      </div>

      {/* Abas de Progresso */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {activeCategories.map((cat, idx) => {
          const count = picks[cat.id]?.length ?? 0;
          const done = count === cat.required_picks;
          const active = !isReviewStep && stepIndex === idx;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setStepIndex(idx);
                setSearch("");
              }}
              className={`shrink-0 flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold border transition ${
                active
                  ? "bg-amber-400 text-zinc-950 border-amber-400"
                  : done
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                  : "bg-[#121824] text-[#94a3b8] border-[#222e42] hover:text-white"
              }`}
            >
              {done && <Check className="h-3.5 w-3.5" />}
              <span>{cat.name}</span>
              <span className="font-mono opacity-80">
                ({count}/{cat.required_picks})
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setStepIndex(activeCategories.length)}
          className={`shrink-0 flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold border transition ${
            isReviewStep
              ? "bg-amber-400 text-zinc-950 border-amber-400"
              : "bg-[#121824] text-[#94a3b8] border-[#222e42] hover:text-white"
          }`}
        >
          Revisar & Enviar
        </button>
      </div>

      {/* Conteúdo da Etapa */}
      {!isReviewStep && currentCategory ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Coluna Esquerda: Seu Ranking Atual */}
          <div className="lg:col-span-5 space-y-4">
            <div className="gold-card rounded-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getCategoryBadgeSrc(currentCategory.slug)}
                  alt={currentCategory.name}
                  className="h-12 w-12 shrink-0 object-contain drop-shadow"
                />
                <div>
                  <h3 className="font-oswald text-xl font-bold uppercase tracking-wide text-amber-200">
                    {currentCategory.name}
                  </h3>
                  <p className="text-xs text-[#94a3b8] mt-0.5">
                    {currentCategory.description}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {Array.from({ length: currentCategory.required_picks }).map((_, i) => {
                  const pid = currentPicks[i];
                  const player = pid ? candidateMap.get(pid) : null;
                  const pts = currentCategory.points_config[i] ?? 1;
                  return (
                    <div
                      key={i}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2.5 ${
                        player
                          ? "border-amber-400/35 bg-amber-400/10"
                          : "border-dashed border-[#222e42] bg-[#0b1017]/60"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 text-center font-oswald text-sm font-bold text-amber-300">
                          {i + 1}º
                        </span>
                        {player ? (
                          <>
                            <PlayerAvatar name={player.name} icon={player.icon} size="sm" />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-zinc-100 truncate">
                                {player.name}
                              </div>
                              <div className="text-[10px] font-oswald tracking-wider text-amber-300/80">
                                +{pts} PTS
                              </div>
                            </div>
                          </>
                        ) : (
                          <span className="text-xs text-zinc-500">
                            Selecione o {i + 1}º colocado ({pts} pts)
                          </span>
                        )}
                      </div>

                      {player && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => movePick(i, -1)}
                            disabled={i === 0}
                            className="rounded-lg p-1 text-zinc-400 hover:bg-[#182232] hover:text-white disabled:opacity-30"
                            title="Subir posição"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePick(i, 1)}
                            disabled={i === currentPicks.length - 1}
                            className="rounded-lg p-1 text-zinc-400 hover:bg-[#182232] hover:text-white disabled:opacity-30"
                            title="Descer posição"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePick(player.player_id)}
                            className="rounded-lg p-1 text-red-400/80 hover:bg-red-500/15 hover:text-red-300"
                            title="Remover"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStepIndex((s) => Math.max(0, s - 1));
                    setSearch("");
                  }}
                  disabled={stepIndex === 0}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-[#182232] disabled:opacity-30"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Anterior
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStepIndex((s) => s + 1);
                    setSearch("");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-5 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300 transition"
                >
                  {stepIndex === activeCategories.length - 1
                    ? "Revisar Votos"
                    : "Próxima"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Coluna Direita: Lista de Candidatos */}
          <div className="lg:col-span-7 space-y-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar atleta para adicionar..."
                className="w-full rounded-xl border border-[#222e42] bg-[#0b1017] py-2.5 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#3b82f6] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
              {filteredCandidates.map((p) => {
                const isFull = currentPicks.length >= currentCategory.required_picks;
                return (
                  <button
                    key={p.player_id}
                    type="button"
                    onClick={() => addPick(p.player_id)}
                    disabled={isFull}
                    className="flex items-center justify-between rounded-xl border border-[#222e42] bg-[#121824] px-3.5 py-3 text-left hover:border-[#3b82f6]/60 hover:bg-[#182232] transition disabled:opacity-40"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar name={p.name} icon={p.icon} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-zinc-100 truncate">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-[#94a3b8]">
                          {currentCategory.slug === "luva-de-ouro"
                            ? `${p.gk_games}J no gol • ${p.clean_sheets} CS • ${p.season_games}J`
                            : `${p.goals}G • ${p.assists}A • ${p.wins}V (${p.season_games}J)`}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-oswald text-xs font-bold text-amber-300">
                      + #{currentPicks.length + 1}
                    </span>
                  </button>
                );
              })}
              {filteredCandidates.length === 0 && (
                <div className="col-span-full py-8 text-center text-xs text-zinc-500">
                  Nenhum atleta disponível com esse filtro.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Etapa de Revisão Final */
        <div className="gold-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-oswald text-2xl font-bold uppercase tracking-wide gold-text">
              Revisão dos seus Votos
            </h3>
            <p className="text-sm text-[#94a3b8] mt-1">
              Confira todas as categorias antes de confirmar. Você poderá alterar até o fim do prazo.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeCategories.map((cat, idx) => {
              const catPicks = picks[cat.id] ?? [];
              const missing = cat.required_picks - catPicks.length;
              return (
                <div
                  key={cat.id}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    missing > 0
                      ? "border-red-500/40 bg-red-500/5"
                      : "border-[#222e42] bg-[#0b1017]/70"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-zinc-100">{cat.name}</h4>
                    <button
                      type="button"
                      onClick={() => setStepIndex(idx)}
                      className="text-xs text-amber-300 hover:underline"
                    >
                      Editar
                    </button>
                  </div>
                  {missing > 0 && (
                    <div className="text-xs text-red-300">
                      Faltam {missing} escolha(s) nesta categoria.
                    </div>
                  )}
                  <ol className="space-y-1.5 text-sm">
                    {catPicks.map((pid, rankIdx) => {
                      const p = candidateMap.get(pid);
                      const pts = cat.points_config[rankIdx] ?? 1;
                      return (
                        <li
                          key={pid}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="text-zinc-200">
                            <span className="font-oswald text-amber-400 mr-2">
                              {rankIdx + 1}º
                            </span>
                            {p?.name ?? pid}
                          </span>
                          <span className="font-oswald text-zinc-500">+{pts} pts</span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStepIndex(activeCategories.length - 1)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-[#222e42] px-6 py-3 text-sm font-semibold text-zinc-300 hover:bg-[#182232]"
            >
              <ArrowLeft className="h-4 w-4" /> Voltar
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!allComplete || submitting}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 px-8 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/25 hover:brightness-110 transition disabled:opacity-40"
            >
              <CheckCircle2 className="h-5 w-5" />
              {submitting
                ? "Salvando votos..."
                : lookup.voter.has_voted
                ? "Atualizar Meu Voto"
                : "Confirmar e Enviar Voto"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
