"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import type {
  Category,
  CategoryResult,
  Edition,
  EditionStatus,
  PlayerSnapshot,
  Voter,
} from "@/lib/types";

interface AdminOverview {
  edition: Edition;
  categories: Category[];
  players: PlayerSnapshot[];
  voters: Voter[];
  eligibility: Record<string, string[]>;
  voteCounts: Record<string, number>;
  hasAppFutSecret: boolean;
  serverNow: string;
}

type TabKey = "voters" | "eligibility" | "settings" | "results";

interface BallotItem {
  voter_id: string;
  player_id: string;
  player_name: string;
  voted_at: string | null;
  categories: Array<{
    category_id: string;
    category_name: string;
    category_slug: string;
    picks: Array<{
      rank: number;
      points: number;
      nominee_player_id: string;
      nominee_name: string;
    }>;
  }>;
}

interface AdminResultsPayload {
  voterStats: { total: number; voted: number };
  results: CategoryResult[];
  ballots: BallotItem[];
}

function formatDateBr(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR");
}

function toDatetimeLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<TabKey>("voters");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Voters tab state
  const [voterSearch, setVoterSearch] = useState("");
  const [voterFilter, setVoterFilter] = useState<"all" | "pending" | "voted" | "unsent">("all");
  const [minSessions, setMinSessions] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Eligibility tab state
  const [eligSearch, setEligSearch] = useState("");
  const [onlyRookies, setOnlyRookies] = useState(false);
  const [onlyUnassignedOrigin, setOnlyUnassignedOrigin] = useState(false);
  const [onlyMinGames, setOnlyMinGames] = useState(true);

  // Settings tab state
  const [titleInput, setTitleInput] = useState("");
  const [subtitleInput, setSubtitleInput] = useState("");
  const [statusInput, setStatusInput] = useState<EditionStatus>("voting_open");
  const [deadlineInput, setDeadlineInput] = useState("");
  const [minGamesInput, setMinGamesInput] = useState(10);

  // New category form
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [newCatPicks, setNewCatPicks] = useState(3);
  const [newCatAll, setNewCatAll] = useState(true);
  const [newCatCeremonyTopN, setNewCatCeremonyTopN] = useState(5);

  // Edit category inline state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatDesc, setEditCatDesc] = useState("");
  const [editCatPicks, setEditCatPicks] = useState(3);
  const [editCatAll, setEditCatAll] = useState(true);
  const [editCatCeremonyTopN, setEditCatCeremonyTopN] = useState(5);

  // Results tab state (protegido pelo PIN da Cerimônia)
  const [resultsUnlocked, setResultsUnlocked] = useState<boolean | null>(null);
  const [resultsPin, setResultsPin] = useState("");
  const [resultsPinError, setResultsPinError] = useState<string | null>(null);
  const [resultsData, setResultsData] = useState<AdminResultsPayload | null>(null);
  const [resultsView, setResultsView] = useState<"rankings" | "ballots">("rankings");
  const [ballotSearch, setBallotSearch] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  };

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (res.status === 401) {
      setAuthed(false);
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as AdminOverview;
      setData(json);
      setAuthed(true);
      setTitleInput(json.edition.title);
      setSubtitleInput(json.edition.subtitle);
      setStatusInput(json.edition.status);
      setDeadlineInput(toDatetimeLocal(json.edition.voting_ends_at));
      setMinGamesInput(json.edition.min_games_to_be_voted ?? 10);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const loadResults = useCallback(async () => {
    const res = await fetch("/api/admin/results", { cache: "no-store" });
    if (res.status === 401) {
      setResultsUnlocked(false);
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as AdminResultsPayload;
      setResultsData(json);
      setResultsUnlocked(true);
    }
  }, []);

  useEffect(() => {
    if (tab === "results" && authed) {
      loadResults();
    }
  }, [tab, authed, loadResults]);

  const unlockResultsWithPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setResultsPinError(null);
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "ceremony", secret: resultsPin }),
    });
    if (!res.ok) {
      const j = await res.json();
      setResultsPinError(j.error || "PIN incorreto.");
      return;
    }
    setResultsPin("");
    await loadResults();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "admin", secret: password }),
    });
    if (!res.ok) {
      const j = await res.json();
      setLoginError(j.error || "Senha incorreta.");
      return;
    }
    setPassword("");
    await loadOverview();
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth?role=admin", { method: "DELETE" });
    setAuthed(false);
    setData(null);
  };

  const generateAllVoters = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/voters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate_all", min_sessions: minSessions }),
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`${json.created} código(s) gerado(s) com sucesso!`);
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const regenerateUnsentVoters = async () => {
    const unsentCount = (data?.voters ?? []).filter(
      (v) => !v.invite_sent && !v.has_voted
    ).length;
    if (unsentCount === 0) {
      showToast("Não há códigos pendentes de envio para regerar.");
      return;
    }
    if (
      !confirm(
        `Regerar os códigos de ${unsentCount} eleitor(es) que ainda não receberam convite nem votaram?`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/voters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate_unsent" }),
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`${json.updated} código(s) regerado(s) no novo formato!`);
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleInviteSent = async (voter: Voter, nextVal?: boolean) => {
    const target = nextVal ?? !voter.invite_sent;
    await fetch("/api/admin/voters", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voter_id: voter.id, invite_sent: target }),
    });
    await loadOverview();
  };

  const regenerateCode = async (voter: Voter) => {
    await fetch("/api/admin/voters", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voter_id: voter.id, regenerate_code: true }),
    });
    showToast(`Novo código gerado para ${voter.player_name}`);
    await loadOverview();
  };

  const deleteVoter = async (voter: Voter) => {
    if (!confirm(`Remover ${voter.player_name} da lista de eleitores?`)) return;
    await fetch(`/api/admin/voters?id=${encodeURIComponent(voter.id)}`, {
      method: "DELETE",
    });
    await loadOverview();
  };

  const copyWhatsAppInvite = async (voter: Voter) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/?code=${voter.access_code}#votar`;
    const msg = `Fala ${voter.player_name}! 🏆\n\nA votação do *${data?.edition.title ?? "Ballon d'Or 2026.2"}* está aberta!\n\nAcesse: ${url}\nSeu código pessoal: *${voter.access_code}*\n\nVocê pode consultar as estatísticas na mesma tela e editar seu voto até o fim do prazo. Os resultados são secretos até a cerimônia!`;
    await navigator.clipboard.writeText(msg);
    setCopiedId(voter.id);
    setTimeout(() => setCopiedId((c) => (c === voter.id ? null : c)), 2000);
    if (!voter.invite_sent) {
      await toggleInviteSent(voter, true);
    }
    showToast(`Mensagem de ${voter.player_name} copiada e marcada como enviada!`);
  };

  const customEligCategories = useMemo(
    () => (data?.categories ?? []).filter((c) => c.kind === "ranked" && !c.use_all_players),
    [data]
  );

  const casaCat = customEligCategories.find((c) => c.slug === "melhor-casa");
  const estrangeiroCat = customEligCategories.find((c) => c.slug === "melhor-estrangeiro");
  const hasOriginPair = Boolean(casaCat && estrangeiroCat);
  const otherCustomEligCategories = useMemo(
    () =>
      customEligCategories.filter(
        (c) => !hasOriginPair || (c.id !== casaCat?.id && c.id !== estrangeiroCat?.id)
      ),
    [customEligCategories, hasOriginPair, casaCat, estrangeiroCat]
  );

  const setPlayerOrigin = async (
    playerId: string,
    origin: "none" | "casa" | "estrangeiro"
  ) => {
    if (!casaCat || !estrangeiroCat) return;
    if (origin === "none") {
      await fetch("/api/admin/eligibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          player_id: playerId,
          remove_category_ids: [casaCat.id, estrangeiroCat.id],
        }),
      });
    } else {
      const targetCat = origin === "casa" ? casaCat.id : estrangeiroCat.id;
      const otherCat = origin === "casa" ? estrangeiroCat.id : casaCat.id;
      await fetch("/api/admin/eligibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category_id: targetCat,
          player_id: playerId,
          eligible: true,
          mutually_exclusive_category_id: otherCat,
        }),
      });
    }
    await loadOverview();
  };

  const toggleEligibility = async (categoryId: string, playerId: string, currentlyEligible: boolean) => {
    await fetch("/api/admin/eligibility", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category_id: categoryId,
        player_id: playerId,
        eligible: !currentlyEligible,
      }),
    });
    await loadOverview();
  };

  const saveEdition = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/edition", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: titleInput,
          subtitle: subtitleInput,
          status: statusInput,
          voting_ends_at: deadlineInput ? new Date(deadlineInput).toISOString() : undefined,
          min_games_to_be_voted: minGamesInput,
        }),
      });
      if (res.ok) {
        showToast("Configurações da edição salvas!");
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const syncStats = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/sync", { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        showToast(
          `${json.count} jogadores sincronizados (${
            json.source === "supabase" ? "App-fut ao vivo" : "snapshot local"
          }).`
        );
        await loadOverview();
      } else {
        showToast(json.error || "Erro ao sincronizar.");
      }
    } finally {
      setBusy(false);
    }
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCatName,
          description: newCatDesc,
          max_picks: newCatPicks,
          use_all_players: newCatAll,
          ceremony_top_n: newCatCeremonyTopN,
        }),
      });
      if (res.ok) {
        setNewCatName("");
        setNewCatDesc("");
        showToast("Nova categoria adicionada!");
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const startEditCategory = (cat: Category) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatDesc(cat.description);
    setEditCatPicks(cat.max_picks);
    setEditCatAll(cat.use_all_players);
    setEditCatCeremonyTopN(cat.ceremony_top_n);
  };

  const saveEditCategory = async (cat: Category) => {
    setBusy(true);
    try {
      const hasVotes = (data?.voteCounts?.[cat.id] ?? 0) > 0;
      const payload: Record<string, unknown> = {
        id: cat.id,
        name: editCatName,
        description: editCatDesc,
        ceremony_top_n: editCatCeremonyTopN,
      };
      if (cat.kind === "ranked" && !hasVotes) {
        payload.max_picks = editCatPicks;
        payload.use_all_players = editCatAll;
      }
      const res = await fetch("/api/admin/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Erro ao atualizar categoria.");
        return;
      }
      setEditingCatId(null);
      showToast("Categoria atualizada!");
      await loadOverview();
    } finally {
      setBusy(false);
    }
  };

  const deleteCategory = async (cat: Category) => {
    if (!confirm(`Remover a categoria "${cat.name}"?`)) return;
    await fetch(`/api/admin/categories?id=${encodeURIComponent(cat.id)}`, {
      method: "DELETE",
    });
    await loadOverview();
  };

  const ceremonyOrderedCategories = useMemo(() => {
    return [...(data?.categories ?? [])].sort((a, b) => {
      if (a.ceremony_order !== b.ceremony_order) {
        return a.ceremony_order - b.ceremony_order;
      }
      return a.display_order - b.display_order;
    });
  }, [data]);

  const moveCeremonyOrder = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= ceremonyOrderedCategories.length) return;
    const next = [...ceremonyOrderedCategories];
    [next[idx], next[target]] = [next[target], next[idx]];
    await fetch("/api/admin/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorder_ceremony: next.map((c) => c.id) }),
    });
    await loadOverview();
  };

  const filteredVoters = useMemo(() => {
    const q = voterSearch.trim().toLowerCase();
    return (data?.voters ?? []).filter((v) => {
      if (q && !v.player_name.toLowerCase().includes(q) && !v.access_code.toLowerCase().includes(q)) {
        return false;
      }
      if (voterFilter === "pending") return !v.has_voted;
      if (voterFilter === "voted") return v.has_voted;
      if (voterFilter === "unsent") return !v.invite_sent;
      return true;
    });
  }, [data, voterSearch, voterFilter]);

  const minGamesRequired = data?.edition.min_games_to_be_voted ?? 10;

  const unassignedOriginCount = useMemo(() => {
    if (!casaCat || !estrangeiroCat) return 0;
    const casaSet = new Set(data?.eligibility[casaCat.id] ?? []);
    const estSet = new Set(data?.eligibility[estrangeiroCat.id] ?? []);
    return (data?.players ?? []).filter(
      (p) =>
        (!onlyMinGames || p.season_games >= minGamesRequired) &&
        !casaSet.has(p.player_id) &&
        !estSet.has(p.player_id)
    ).length;
  }, [data, casaCat, estrangeiroCat, onlyMinGames, minGamesRequired]);

  const filteredPlayers = useMemo(() => {
    const q = eligSearch.trim().toLowerCase();
    const casaSet = casaCat ? new Set(data?.eligibility[casaCat.id] ?? []) : null;
    const estSet = estrangeiroCat
      ? new Set(data?.eligibility[estrangeiroCat.id] ?? [])
      : null;

    return (data?.players ?? []).filter((p) => {
      if (onlyMinGames && p.season_games < minGamesRequired) return false;
      if (onlyRookies && p.prior_games > 0) return false;
      if (
        onlyUnassignedOrigin &&
        casaSet &&
        estSet &&
        (casaSet.has(p.player_id) || estSet.has(p.player_id))
      ) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [
    data,
    eligSearch,
    onlyRookies,
    onlyUnassignedOrigin,
    onlyMinGames,
    minGamesRequired,
    casaCat,
    estrangeiroCat,
  ]);

  // Tela de Login Admin
  if (authed === false) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="mx-auto max-w-md w-full px-4 py-16">
          <div className="gold-card rounded-3xl p-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300">
                <Shield className="h-6 w-6" />
              </div>
              <h1 className="text-2xl font-black gold-text">Painel Admin</h1>
              <p className="text-xs text-zinc-400">
                Gerencie eleitores, elegíveis e configurações. Os resultados finais ficam protegidos separadamente pelo PIN da Cerimônia.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha de administrador"
                autoFocus
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
              {loginError && <p className="text-xs text-red-400">{loginError}</p>}
              <button
                type="submit"
                className="w-full rounded-full bg-amber-400 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-300 transition"
              >
                Entrar
              </button>
            </form>
          </div>
          {/* TAB 4: RESULTADOS & AUDITORIA (PROTEGIDO POR PIN) */}
        {tab === "results" && (
          <div className="space-y-5">
            {resultsUnlocked === false ? (
              <div className="gold-card max-w-md mx-auto rounded-3xl p-8 text-center space-y-5">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300">
                  <Lock className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-oswald text-2xl font-bold uppercase tracking-wide gold-text">
                    Resultados Protegidos
                  </h2>
                  <p className="text-xs text-[#94a3b8]">
                    Digite o <strong>PIN da Cerimônia</strong> para visualizar parciais, estatísticas dos votos e cédulas individuais.
                  </p>
                </div>
                <form onSubmit={unlockResultsWithPin} className="space-y-3">
                  <input
                    type="password"
                    value={resultsPin}
                    onChange={(e) => setResultsPin(e.target.value)}
                    placeholder="PIN da Cerimônia"
                    autoFocus
                    className="w-full rounded-xl border border-[#222e42] bg-[#0b1017] px-4 py-3 text-center font-mono text-lg tracking-[0.35em] text-amber-200 focus:border-[#3b82f6] focus:outline-none"
                  />
                  {resultsPinError && (
                    <p className="text-xs text-red-400">{resultsPinError}</p>
                  )}
                  <button
                    type="submit"
                    className="w-full rounded-full bg-amber-400 py-2.5 text-sm font-bold text-zinc-950 hover:bg-amber-300"
                  >
                    Destravar Resultados
                  </button>
                </form>
              </div>
            ) : !resultsData ? (
              <div className="py-16 text-center text-sm text-[#94a3b8]">
                Carregando apuração...
              </div>
            ) : (
              <>
                {/* Barra de Resumo + Ações */}
                <div className="gold-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-6">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[#94a3b8]">
                        Participação
                      </div>
                      <div className="font-oswald text-2xl font-bold text-amber-300">
                        {resultsData.voterStats.voted} / {resultsData.voterStats.total}{" "}
                        <span className="text-sm text-[#94a3b8]">
                          (
                          {resultsData.voterStats.total > 0
                            ? Math.round(
                                (resultsData.voterStats.voted /
                                  resultsData.voterStats.total) *
                                  100
                              )
                            : 0}
                          %)
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[#94a3b8]">
                        Cédulas registradas
                      </div>
                      <div className="font-oswald text-2xl font-bold text-white">
                        {resultsData.ballots.length}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={loadResults}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] bg-[#182232] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-[#3b82f6]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Atualizar
                    </button>
                    <a
                      href="/api/admin/ceremony/export?mode=anonymized"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] bg-[#182232] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-[#3b82f6]"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV Anônimo
                    </a>
                    <a
                      href="/api/admin/ceremony/export?mode=full"
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV Completo
                    </a>
                  </div>
                </div>

                {/* Sub-abas: Rankings vs Cédulas Individuais */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setResultsView("rankings")}
                    className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                      resultsView === "rankings"
                        ? "bg-[#2563eb] text-white"
                        : "bg-[#121824] text-[#94a3b8] border border-[#222e42] hover:text-white"
                    }`}
                  >
                    Rankings por Categoria
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultsView("ballots")}
                    className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                      resultsView === "ballots"
                        ? "bg-[#2563eb] text-white"
                        : "bg-[#121824] text-[#94a3b8] border border-[#222e42] hover:text-white"
                    }`}
                  >
                    Como cada pessoa votou ({resultsData.ballots.length})
                  </button>
                </div>

                {resultsView === "rankings" ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {resultsData.results.map((r) => {
                      const isAuto = r.category.kind === "auto_stat";
                      const unit =
                        r.category.stat_metric === "goals"
                          ? "gols"
                          : r.category.stat_metric === "assists"
                          ? "assists"
                          : "pts";
                      const distinctFirsts = r.standings.filter(
                        (s) => s.first_place_votes > 0
                      ).length;

                      return (
                        <div
                          key={r.category.id}
                          className={`gold-card rounded-2xl p-5 space-y-3 ${
                            r.category.slug === "ballon-dor" ? "lg:col-span-2" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222e42] pb-3">
                            <div>
                              <h3 className="font-oswald text-lg font-bold uppercase tracking-wide text-amber-200">
                                {r.category.name}
                              </h3>
                              <p className="text-[11px] text-[#94a3b8]">
                                {isAuto
                                  ? "Estatística absoluta do App-fut"
                                  : `${r.total_voters} votante(s) • ${r.standings.length} atleta(s) citado(s) • ${distinctFirsts} opção(ões) em 1º lugar`}
                              </p>
                            </div>
                          </div>

                          {r.standings.length === 0 ? (
                            <p className="text-xs text-zinc-500 py-4 text-center">
                              Nenhum voto registrado ainda nesta categoria.
                            </p>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead className="text-[10px] uppercase tracking-wider text-[#94a3b8] border-b border-[#222e42]">
                                  <tr>
                                    <th className="py-2 pr-2 w-8">#</th>
                                    <th className="py-2 pr-2">Atleta</th>
                                    <th className="py-2 px-2 text-right text-amber-300">
                                      {unit}
                                    </th>
                                    {!isAuto && (
                                      <>
                                        <th className="py-2 px-2 text-center">1º</th>
                                        <th className="py-2 px-2 text-center">2º</th>
                                        <th className="py-2 px-2 text-center">3º</th>
                                        <th className="py-2 px-2 text-center">Cits</th>
                                      </>
                                    )}
                                    <th className="py-2 pl-2 text-right">Stats</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#222e42]/50">
                                  {r.standings.slice(0, r.category.slug === "ballon-dor" ? 15 : 8).map((s) => (
                                    <tr key={s.player_id} className="hover:bg-[#182232]/50">
                                      <td className="py-2 pr-2 font-oswald font-bold text-amber-300">
                                        {s.rank}º
                                      </td>
                                      <td className="py-2 pr-2">
                                        <div className="flex items-center gap-2">
                                          <PlayerAvatar name={s.name} icon={s.icon} size="sm" />
                                          <span className="font-semibold text-zinc-100">
                                            {s.name}
                                          </span>
                                        </div>
                                      </td>
                                      <td className="py-2 px-2 text-right font-oswald text-sm font-bold text-amber-300">
                                        {s.points}
                                      </td>
                                      {!isAuto && (
                                        <>
                                          <td className="py-2 px-2 text-center font-mono text-zinc-200">
                                            {s.first_place_votes}
                                          </td>
                                          <td className="py-2 px-2 text-center font-mono text-zinc-400">
                                            {s.second_place_votes}
                                          </td>
                                          <td className="py-2 px-2 text-center font-mono text-zinc-400">
                                            {s.third_place_votes}
                                          </td>
                                          <td className="py-2 px-2 text-center font-mono text-zinc-300">
                                            {s.total_mentions}
                                          </td>
                                        </>
                                      )}
                                      <td className="py-2 pl-2 text-right font-mono text-[11px] text-[#94a3b8]">
                                        {s.stats.goals}G/{s.stats.assists}A ({s.stats.season_games}J)
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="relative max-w-md">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                      <input
                        type="text"
                        value={ballotSearch}
                        onChange={(e) => setBallotSearch(e.target.value)}
                        placeholder="Filtrar por nome do eleitor..."
                        className="w-full rounded-xl border border-[#222e42] bg-[#0b1017] py-2.5 pl-10 pr-4 text-sm text-zinc-100 focus:border-[#3b82f6] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-3">
                      {resultsData.ballots
                        .filter((b) =>
                          ballotSearch.trim()
                            ? b.player_name
                                .toLowerCase()
                                .includes(ballotSearch.trim().toLowerCase())
                            : true
                        )
                        .map((b) => (
                          <div
                            key={b.voter_id}
                            className="gold-card rounded-2xl p-5 space-y-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222e42] pb-2.5">
                              <div className="font-oswald text-lg font-bold text-amber-200">
                                {b.player_name}
                              </div>
                              <div className="text-[11px] font-mono text-[#94a3b8]">
                                {b.voted_at
                                  ? `Enviado em ${new Date(b.voted_at).toLocaleString("pt-BR")}`
                                  : ""}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                              {b.categories.map((cat) => (
                                <div
                                  key={cat.category_id}
                                  className="rounded-xl border border-[#222e42] bg-[#0b1017]/70 p-3 space-y-1.5"
                                >
                                  <div className="text-xs font-bold text-[#60a5fa]">
                                    {cat.category_name}
                                  </div>
                                  <ol className="space-y-1 text-xs">
                                    {cat.picks.map((pk) => (
                                      <li
                                        key={`${cat.category_id}-${pk.rank}`}
                                        className="flex items-center justify-between"
                                      >
                                        <span className="text-zinc-200 truncate">
                                          <span className="font-oswald text-amber-400 mr-1.5">
                                            {pk.rank}º
                                          </span>
                                          {pk.nominee_name}
                                        </span>
                                        <span className="font-mono text-[10px] text-zinc-500 pl-2 shrink-0">
                                          +{pk.points}
                                        </span>
                                      </li>
                                    ))}
                                  </ol>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      {resultsData.ballots.length === 0 && (
                        <div className="gold-card rounded-2xl p-10 text-center text-xs text-zinc-500">
                          Nenhum voto registrado ainda.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>
      </div>
    );
  }

  if (authed === null || !data) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="py-24 text-center text-zinc-400">Carregando painel...</main>
      </div>
    );
  }

  const votedCount = data.voters.filter((v) => v.has_voted).length;
  const sentCount = data.voters.filter((v) => v.invite_sent).length;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-amber-400/40 bg-zinc-900/95 px-4 py-3 text-xs font-semibold text-amber-200 shadow-2xl">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black gold-text">
              Painel Admin • {data.edition.title}
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Status atual:{" "}
              <span className="font-mono text-amber-300">{data.edition.status}</span> •{" "}
              {votedCount}/{data.voters.length} votaram • {sentCount} convites enviados
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/cerimonia"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/20 hover:brightness-110 transition"
            >
              <Sparkles className="h-4 w-4" />
              Modo Cerimônia (PIN)
            </Link>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-3.5 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-900"
            >
              <LogOut className="h-4 w-4" /> Sair
            </button>
          </div>
        </div>

        {/* Abas */}
        <div className="flex items-center gap-2 border-b border-zinc-800 pb-3 overflow-x-auto">
          {[
            { id: "voters" as TabKey, label: `Eleitores & Zap (${data.voters.length})`, icon: Users },
            { id: "eligibility" as TabKey, label: `Elegíveis (${data.players.length})`, icon: UserCheck },
            { id: "settings" as TabKey, label: "Edição & Categorias", icon: Settings },
            { id: "results" as TabKey, label: "Resultados (PIN)", icon: BarChart3 },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`shrink-0 flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition ${
                tab === id
                  ? "bg-amber-400 text-zinc-950"
                  : "bg-zinc-900 text-zinc-400 hover:text-zinc-100 border border-zinc-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {/* TAB 1: ELEITORES & CONVITES */}
        {tab === "voters" && (
          <div className="space-y-4">
            <div className="gold-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-bold text-zinc-100">
                  Gerar códigos pessoais em lote
                </div>
                <p className="text-xs text-zinc-400">
                  Cria um código único para cada jogador da temporada {data.edition.season_name} que ainda não tem código.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-zinc-400 flex items-center gap-1.5">
                  Mín. peladas:
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={minSessions}
                    onChange={(e) => setMinSessions(Number(e.target.value))}
                    className="w-16 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-center font-mono text-xs text-zinc-100"
                  />
                </label>
                <button
                  onClick={generateAllVoters}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Gerar Códigos
                </button>
                <button
                  onClick={regenerateUnsentVoters}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/10 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Regerar não enviados
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={voterSearch}
                  onChange={(e) => setVoterSearch(e.target.value)}
                  placeholder="Buscar por nome ou código..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-4 text-sm text-zinc-100 focus:border-amber-400/60 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5">
                {[
                  { k: "all", l: "Todos" },
                  { k: "unsent", l: "Não enviados" },
                  { k: "pending", l: "Falta votar" },
                  { k: "voted", l: "Já votaram" },
                ].map((f) => (
                  <button
                    key={f.k}
                    onClick={() => setVoterFilter(f.k as typeof voterFilter)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                      voterFilter === f.k
                        ? "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                        : "bg-zinc-900 text-zinc-400 border border-zinc-800"
                    }`}
                  >
                    {f.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="gold-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Atleta</th>
                      <th className="px-4 py-3">Código</th>
                      <th className="px-4 py-3 text-center">Convite Enviado</th>
                      <th className="px-4 py-3 text-center">Status Voto</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {filteredVoters.map((v) => (
                      <tr key={v.id} className="hover:bg-zinc-900/40">
                        <td className="px-4 py-3 font-semibold text-zinc-100">
                          {v.player_name}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-amber-300">
                          {v.access_code}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => toggleInviteSent(v)}
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold border transition ${
                              v.invite_sent
                                ? "bg-sky-500/15 text-sky-300 border-sky-500/35"
                                : "bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-zinc-200"
                            }`}
                          >
                            <Send className="h-3 w-3" />
                            {v.invite_sent ? "Enviado" : "Pendente"}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {v.has_voted ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-xs font-semibold text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> Votou
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-zinc-900 border border-zinc-800 px-3 py-1 text-xs text-zinc-500">
                              Aguardando
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => copyWhatsAppInvite(v)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/35 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/25"
                            >
                              {copiedId === v.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5" /> Copiado!
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" /> Copiar Zap
                                </>
                              )}
                            </button>
                            <button
                              onClick={() => regenerateCode(v)}
                              title="Gerar novo código"
                              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => deleteVoter(v)}
                              title="Remover eleitor"
                              className="rounded-lg p-1.5 text-red-400/70 hover:bg-red-500/15 hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredVoters.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-xs text-zinc-500">
                          Nenhum eleitor nesta lista. Clique em &quot;Gerar Códigos&quot; acima para criar os códigos da temporada!
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ELEGÍVEIS (COM DATA DE CRIAÇÃO E 1ª PELADA) */}
        {tab === "eligibility" && (
          <div className="space-y-4">
            <div className="gold-card rounded-2xl p-4 space-y-2">
              <div className="text-sm font-bold text-zinc-100">
                Gestão de Elegíveis (Casa INF/UFG, Estrangeiro, Revelação)
              </div>
              <p className="text-xs text-zinc-400">
                Use as colunas <strong>Perfil criado</strong>, <strong>1ª Pelada</strong> e{" "}
                <strong>Jogos antes de 2026.2</strong> para decidir quem entra em <strong>Revelação</strong>. Marcar{" "}
                <em>Casa</em> desmarca <em>Estrangeiro</em> automaticamente (e vice-versa).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={eligSearch}
                  onChange={(e) => setEligSearch(e.target.value)}
                  placeholder="Filtrar atleta..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-4 text-sm text-zinc-100 focus:border-amber-400/60 focus:outline-none"
                />
              </div>
              <button
                onClick={() => setOnlyMinGames((v) => !v)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold border transition ${
                  onlyMinGames
                    ? "bg-[#2563eb]/20 text-[#60a5fa] border-[#3b82f6]/45"
                    : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                }`}
              >
                Aptos (≥ {minGamesRequired} jogos)
              </button>
              {hasOriginPair && (
                <button
                  onClick={() => setOnlyUnassignedOrigin((v) => !v)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold border transition ${
                    onlyUnassignedOrigin
                      ? "bg-amber-400/20 text-amber-200 border-amber-400/50"
                      : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  Sem escolha ({unassignedOriginCount})
                </button>
              )}
              <button
                onClick={() => setOnlyRookies((v) => !v)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold border transition ${
                  onlyRookies
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                }`}
              >
                Apenas estreantes na 2026.2
              </button>
            </div>

            <div className="gold-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Atleta</th>
                      <th className="px-3 py-3 text-center">Perfil criado</th>
                      <th className="px-3 py-3 text-center">1ª Pelada</th>
                      <th className="px-3 py-3 text-center">Antes / 2026.2</th>
                      {hasOriginPair && casaCat && estrangeiroCat && (
                        <th className="px-3 py-3 text-center">
                          <div>Origem (Casa / Estrangeiro)</div>
                          <div className="font-mono text-[10px] text-amber-400">
                            INF: {(data.eligibility[casaCat.id] ?? []).length} • Est:{" "}
                            {(data.eligibility[estrangeiroCat.id] ?? []).length}
                          </div>
                        </th>
                      )}
                      {otherCustomEligCategories.map((cat) => (
                        <th key={cat.id} className="px-3 py-3 text-center">
                          <div>{cat.name.replace("Melhor Atleta ", "")}</div>
                          <div className="font-mono text-[10px] text-amber-400">
                            ({(data.eligibility[cat.id] ?? []).length})
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {filteredPlayers.map((p) => {
                      const isCasa = casaCat
                        ? (data.eligibility[casaCat.id] ?? []).includes(p.player_id)
                        : false;
                      const isEst = estrangeiroCat
                        ? (data.eligibility[estrangeiroCat.id] ?? []).includes(p.player_id)
                        : false;
                      const origin: "none" | "casa" | "estrangeiro" = isCasa
                        ? "casa"
                        : isEst
                        ? "estrangeiro"
                        : "none";

                      return (
                        <tr key={p.player_id} className="hover:bg-zinc-900/40">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <PlayerAvatar name={p.name} icon={p.icon} size="sm" />
                              <div>
                                <div className="font-semibold text-zinc-100">{p.name}</div>
                                <div className="text-[11px] text-zinc-500">
                                  {p.goals}G • {p.assists}A • {p.season_sessions} peladas
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center font-mono text-xs text-zinc-400">
                            {formatDateBr(p.created_at)}
                          </td>
                          <td className="px-3 py-3 text-center font-mono text-xs text-amber-200/80">
                            {formatDateBr(p.first_session_date)}
                          </td>
                          <td className="px-3 py-3 text-center font-mono text-xs">
                            {p.prior_games === 0 ? (
                              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                Estreante ({p.season_games}J)
                              </span>
                            ) : (
                              <span className="text-zinc-400">
                                {p.prior_games}J antes / {p.season_games}J agora
                              </span>
                            )}
                          </td>
                          <button
                onClick={() => setOnlyMinGames((v) => !v)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold border transition ${
                  onlyMinGames
                    ? "bg-[#2563eb]/20 text-[#60a5fa] border-[#3b82f6]/45"
                    : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                }`}
              >
                Aptos (≥ {minGamesRequired} jogos)
              </button>
              {hasOriginPair && (
                            <td className="px-3 py-3 text-center">
                              <div className="inline-flex rounded-lg border border-[#222e42] bg-[#0b1017] p-0.5">
                                {[
                                  { val: "none" as const, label: "Sem escolha" },
                                  { val: "casa" as const, label: "INF/UFG" },
                                  { val: "estrangeiro" as const, label: "Estrangeiro" },
                                ].map((opt) => {
                                  const active = origin === opt.val;
                                  return (
                                    <button
                                      key={opt.val}
                                      type="button"
                                      onClick={() => setPlayerOrigin(p.player_id, opt.val)}
                                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                                        active
                                          ? opt.val === "casa"
                                            ? "bg-[#2563eb] text-white shadow-sm"
                                            : opt.val === "estrangeiro"
                                            ? "bg-amber-400 text-zinc-950 shadow-sm"
                                            : "bg-[#1e2b40] text-zinc-200"
                                          : "text-zinc-500 hover:text-zinc-200"
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          )}
                          {otherCustomEligCategories.map((cat) => {
                            const isElig = (data.eligibility[cat.id] ?? []).includes(
                              p.player_id
                            );
                            return (
                              <td key={cat.id} className="px-3 py-3 text-center">
                                <button
                                  onClick={() =>
                                    toggleEligibility(cat.id, p.player_id, isElig)
                                  }
                                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                                    isElig
                                      ? "bg-amber-400 text-zinc-950 border-amber-300 font-bold"
                                      : "bg-zinc-950 text-zinc-600 border-zinc-800 hover:border-zinc-600"
                                  }`}
                                >
                                  {isElig ? <Check className="h-4 w-4" /> : ""}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                    {filteredPlayers.length === 0 && (
                      <tr>
                        <td
                          colSpan={
                            4 +
                            (hasOriginPair ? 1 : 0) +
                            otherCustomEligCategories.length
                          }
                          className="px-4 py-10 text-center text-xs text-zinc-500"
                        >
                          Nenhum atleta encontrado com esses filtros.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: EDIÇÃO & CATEGORIAS */}
        {tab === "settings" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Configurações da Edição */}
            <form onSubmit={saveEdition} className="gold-card rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-amber-200">
                Configurações da Edição
              </h2>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Título</label>
                  <input
                    type="text"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Subtítulo</label>
                  <input
                    type="text"
                    value={subtitleInput}
                    onChange={(e) => setSubtitleInput(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Fase da Linha do Tempo
                  </label>
                  <select
                    value={statusInput}
                    onChange={(e) => setStatusInput(e.target.value as EditionStatus)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100"
                  >
                    <option value="draft">1. Rascunho (em preparação)</option>
                    <option value="voting_open">2. Votação Aberta (Countdown ativo)</option>
                    <option value="voting_closed">3. Votação Encerrada (aguardando cerimônia)</option>
                    <option value="ceremony">4. Em Cerimônia Presencial</option>
                    <option value="published">5. Publicado (Landing Page somente leitura)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Encerramento do Countdown
                  </label>
                  <input
                    type="datetime-local"
                    value={deadlineInput}
                    onChange={(e) => setDeadlineInput(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Mínimo de jogos na temporada para poder ser votado
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={minGamesInput}
                    onChange={(e) => setMinGamesInput(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100"
                  />
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Atletas com menos de {minGamesInput} jogos em {data.edition.season_name} não aparecem como opção em nenhuma categoria votada.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-full bg-amber-400 px-6 py-2.5 text-xs font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  Salvar Alterações
                </button>
                <button
                  type="button"
                  onClick={syncStats}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sincronizar Stats App-fut (read-only)
                </button>
              </div>
              <p className="text-[11px] text-zinc-500">
                Conexão App-fut ao vivo:{" "}
                {data.hasAppFutSecret ? (
                  <span className="text-emerald-400">Configurada (read-only)</span>
                ) : (
                  <span className="text-amber-300">
                    Usando snapshot inicial (adicione APPFUT_SUPABASE_SECRET_KEY no .env para sync ao vivo)
                  </span>
                )}
              </p>
            </form>

            {/* Categorias */}
            <div className="gold-card rounded-2xl p-6 space-y-5">
              <h2 className="text-lg font-bold text-amber-200">
                Categorias ({data.categories.length})
              </h2>

              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {ceremonyOrderedCategories.map((cat, idx) => {
                  const voteCount = data.voteCounts?.[cat.id] ?? 0;
                  const isEditing = editingCatId === cat.id;

                  if (isEditing) {
                    return (
                      <div
                        key={cat.id}
                        className="rounded-xl border border-amber-400/40 bg-[#0b1017] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                            Editando Categoria
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="text-zinc-400 hover:text-white"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={editCatName}
                          onChange={(e) => setEditCatName(e.target.value)}
                          placeholder="Nome"
                          className="w-full rounded-lg border border-[#222e42] bg-[#121824] px-3 py-2 text-sm text-zinc-100"
                        />
                        <input
                          type="text"
                          value={editCatDesc}
                          onChange={(e) => setEditCatDesc(e.target.value)}
                          placeholder="Descrição"
                          className="w-full rounded-lg border border-[#222e42] bg-[#121824] px-3 py-2 text-xs text-zinc-200"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <label className="space-y-1">
                            <span className="text-[#94a3b8] block">
                              Top exibido na Cerimônia (sempre editável)
                            </span>
                            <select
                              value={editCatCeremonyTopN}
                              onChange={(e) => setEditCatCeremonyTopN(Number(e.target.value))}
                              className="w-full rounded-lg border border-[#222e42] bg-[#121824] px-2.5 py-1.5 text-zinc-100"
                            >
                              <option value={3}>Top 3 (Pódio)</option>
                              <option value={5}>Top 5</option>
                              <option value={8}>Top 8</option>
                              <option value={10}>Top 10</option>
                            </select>
                          </label>

                          {cat.kind === "ranked" && (
                            <label className="space-y-1">
                              <span className="text-[#94a3b8] block">
                                Método de Votação
                              </span>
                              <select
                                value={editCatPicks}
                                onChange={(e) => setEditCatPicks(Number(e.target.value))}
                                disabled={voteCount > 0}
                                className="w-full rounded-lg border border-[#222e42] bg-[#121824] px-2.5 py-1.5 text-zinc-100 disabled:opacity-45"
                              >
                                <option value={1}>Top 1 (Voto único)</option>
                                <option value={3}>Top 3 (5, 3, 1 pts)</option>
                                <option value={5}>Top 5 (5, 4, 3, 2, 1 pts)</option>
                                <option value={10}>Top 10 (France Football)</option>
                              </select>
                            </label>
                          )}
                        </div>

                        {cat.kind === "ranked" && (
                          <label className="flex items-center gap-2 text-xs text-zinc-300">
                            <input
                              type="checkbox"
                              checked={editCatAll}
                              onChange={(e) => setEditCatAll(e.target.checked)}
                              disabled={voteCount > 0}
                            />
                            <span className={voteCount > 0 ? "opacity-50" : ""}>
                              Todos os jogadores elegíveis
                            </span>
                          </label>
                        )}

                        {cat.kind === "ranked" && voteCount > 0 && (
                          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                            <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                            <span>
                              Esta categoria já possui <strong>{voteCount} voto(s)</strong>. O método de votação está travado para não invalidar votos; você ainda pode alterar o nome, descrição e o Top exibido na cerimônia.
                            </span>
                          </div>
                        )}

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="rounded-full border border-[#222e42] px-3.5 py-1.5 text-xs text-zinc-300"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditCategory(cat)}
                            disabled={busy}
                            className="rounded-full bg-amber-400 px-4 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-300"
                          >
                            Salvar
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between rounded-xl border border-[#222e42] bg-[#0b1017]/60 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#182232] border border-[#222e42] font-oswald text-xs font-bold text-amber-300"
                          title="Ordem na Cerimônia"
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-zinc-100 truncate">
                            {cat.name}
                          </div>
                          <div className="text-[11px] text-[#94a3b8]">
                            {cat.kind === "auto_stat"
                              ? `Automática (${cat.stat_metric})`
                              : `Vota Top ${cat.max_picks} • ${
                                  cat.use_all_players ? "Todos" : "Elegíveis"
                                }`}{" "}
                            •{" "}
                            <span className="text-amber-300/90">
                              Cerimônia: Top {cat.ceremony_top_n}
                            </span>
                            {voteCount > 0 && (
                              <span className="ml-1.5 text-emerald-400">
                                ({voteCount} voto{voteCount > 1 ? "s" : ""})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveCeremonyOrder(idx, -1)}
                          disabled={idx === 0}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#182232] hover:text-white disabled:opacity-25"
                          title="Subir na ordem da cerimônia"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveCeremonyOrder(idx, 1)}
                          disabled={idx === ceremonyOrderedCategories.length - 1}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#182232] hover:text-white disabled:opacity-25"
                          title="Descer na ordem da cerimônia"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditCategory(cat)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#182232] hover:text-amber-300"
                          title="Editar categoria"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {cat.kind === "ranked" && cat.slug !== "ballon-dor" && (
                          <button
                            type="button"
                            onClick={() => deleteCategory(cat)}
                            className="rounded-lg p-1.5 text-red-400/70 hover:bg-red-500/15 hover:text-red-300"
                            title="Remover categoria"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={addCategory} className="border-t border-zinc-800 pt-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Adicionar Nova Categoria
                </div>
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Ex: Gol Mais Bonito / Craque da Galera"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100"
                />
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Descrição curta..."
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100"
                />
                <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                  <label className="flex items-center gap-1.5">
                    Votação:
                    <select
                      value={newCatPicks}
                      onChange={(e) => setNewCatPicks(Number(e.target.value))}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1"
                    >
                      <option value={1}>Top 1</option>
                      <option value={3}>Top 3 (5, 3, 1)</option>
                      <option value={5}>Top 5</option>
                      <option value={10}>Top 10 (France Football)</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5">
                    Cerimônia:
                    <select
                      value={newCatCeremonyTopN}
                      onChange={(e) => setNewCatCeremonyTopN(Number(e.target.value))}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1"
                    >
                      <option value={3}>Top 3</option>
                      <option value={5}>Top 5</option>
                      <option value={10}>Top 10</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newCatAll}
                      onChange={(e) => setNewCatAll(e.target.checked)}
                    />
                    Todos elegíveis
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Criar Categoria
                </button>
              </form>
            </div>
          </div>
        )}
        {/* TAB 4: RESULTADOS & AUDITORIA (PROTEGIDO POR PIN) */}
        {tab === "results" && (
          <div className="space-y-5">
            {resultsUnlocked === false ? (
              <div className="gold-card max-w-md mx-auto rounded-3xl p-8 text-center space-y-5">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300">
                  <Lock className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-oswald text-2xl font-bold uppercase tracking-wide gold-text">
                    Resultados Protegidos
                  </h2>
                  <p className="text-xs text-[#94a3b8]">
                    Digite o <strong>PIN da Cerimônia</strong> para visualizar parciais, estatísticas dos votos e cédulas individuais.
                  </p>
                </div>
                <form onSubmit={unlockResultsWithPin} className="space-y-3">
                  <input
                    type="password"
                    value={resultsPin}
                    onChange={(e) => setResultsPin(e.target.value)}
                    placeholder="PIN da Cerimônia"
                    autoFocus
                    className="w-full rounded-xl border border-[#222e42] bg-[#0b1017] px-4 py-3 text-center font-mono text-lg tracking-[0.35em] text-amber-200 focus:border-[#3b82f6] focus:outline-none"
                  />
                  {resultsPinError && (
                    <p className="text-xs text-red-400">{resultsPinError}</p>
                  )}
                  <button
                    type="submit"
                    className="w-full rounded-full bg-amber-400 py-2.5 text-sm font-bold text-zinc-950 hover:bg-amber-300"
                  >
                    Destravar Resultados
                  </button>
                </form>
              </div>
            ) : !resultsData ? (
              <div className="py-16 text-center text-sm text-[#94a3b8]">
                Carregando apuração...
              </div>
            ) : (
              <>
                {/* Barra de Resumo + Ações */}
                <div className="gold-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-6">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[#94a3b8]">
                        Participação
                      </div>
                      <div className="font-oswald text-2xl font-bold text-amber-300">
                        {resultsData.voterStats.voted} / {resultsData.voterStats.total}{" "}
                        <span className="text-sm text-[#94a3b8]">
                          (
                          {resultsData.voterStats.total > 0
                            ? Math.round(
                                (resultsData.voterStats.voted /
                                  resultsData.voterStats.total) *
                                  100
                              )
                            : 0}
                          %)
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[#94a3b8]">
                        Cédulas registradas
                      </div>
                      <div className="font-oswald text-2xl font-bold text-white">
                        {resultsData.ballots.length}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={loadResults}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] bg-[#182232] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-[#3b82f6]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Atualizar
                    </button>
                    <a
                      href="/api/admin/ceremony/export?mode=anonymized"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#222e42] bg-[#182232] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-[#3b82f6]"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV Anônimo
                    </a>
                    <a
                      href="/api/admin/ceremony/export?mode=full"
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV Completo
                    </a>
                  </div>
                </div>

                {/* Sub-abas: Rankings vs Cédulas Individuais */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setResultsView("rankings")}
                    className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                      resultsView === "rankings"
                        ? "bg-[#2563eb] text-white"
                        : "bg-[#121824] text-[#94a3b8] border border-[#222e42] hover:text-white"
                    }`}
                  >
                    Rankings por Categoria
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultsView("ballots")}
                    className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                      resultsView === "ballots"
                        ? "bg-[#2563eb] text-white"
                        : "bg-[#121824] text-[#94a3b8] border border-[#222e42] hover:text-white"
                    }`}
                  >
                    Como cada pessoa votou ({resultsData.ballots.length})
                  </button>
                </div>

                {resultsView === "rankings" ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {resultsData.results.map((r) => {
                      const isAuto = r.category.kind === "auto_stat";
                      const unit =
                        r.category.stat_metric === "goals"
                          ? "gols"
                          : r.category.stat_metric === "assists"
                          ? "assists"
                          : "pts";
                      const distinctFirsts = r.standings.filter(
                        (s) => s.first_place_votes > 0
                      ).length;

                      return (
                        <div
                          key={r.category.id}
                          className={`gold-card rounded-2xl p-5 space-y-3 ${
                            r.category.slug === "ballon-dor" ? "lg:col-span-2" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222e42] pb-3">
                            <div>
                              <h3 className="font-oswald text-lg font-bold uppercase tracking-wide text-amber-200">
                                {r.category.name}
                              </h3>
                              <p className="text-[11px] text-[#94a3b8]">
                                {isAuto
                                  ? "Estatística absoluta do App-fut"
                                  : `${r.total_voters} votante(s) • ${r.standings.length} atleta(s) citado(s) • ${distinctFirsts} opção(ões) em 1º lugar`}
                              </p>
                            </div>
                          </div>

                          {r.standings.length === 0 ? (
                            <p className="text-xs text-zinc-500 py-4 text-center">
                              Nenhum voto registrado ainda nesta categoria.
                            </p>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead className="text-[10px] uppercase tracking-wider text-[#94a3b8] border-b border-[#222e42]">
                                  <tr>
                                    <th className="py-2 pr-2 w-8">#</th>
                                    <th className="py-2 pr-2">Atleta</th>
                                    <th className="py-2 px-2 text-right text-amber-300">
                                      {unit}
                                    </th>
                                    {!isAuto && (
                                      <>
                                        <th className="py-2 px-2 text-center">1º</th>
                                        <th className="py-2 px-2 text-center">2º</th>
                                        <th className="py-2 px-2 text-center">3º</th>
                                        <th className="py-2 px-2 text-center">Cits</th>
                                      </>
                                    )}
                                    <th className="py-2 pl-2 text-right">Stats</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#222e42]/50">
                                  {r.standings.slice(0, r.category.slug === "ballon-dor" ? 15 : 8).map((s) => (
                                    <tr key={s.player_id} className="hover:bg-[#182232]/50">
                                      <td className="py-2 pr-2 font-oswald font-bold text-amber-300">
                                        {s.rank}º
                                      </td>
                                      <td className="py-2 pr-2">
                                        <div className="flex items-center gap-2">
                                          <PlayerAvatar name={s.name} icon={s.icon} size="sm" />
                                          <span className="font-semibold text-zinc-100">
                                            {s.name}
                                          </span>
                                        </div>
                                      </td>
                                      <td className="py-2 px-2 text-right font-oswald text-sm font-bold text-amber-300">
                                        {s.points}
                                      </td>
                                      {!isAuto && (
                                        <>
                                          <td className="py-2 px-2 text-center font-mono text-zinc-200">
                                            {s.first_place_votes}
                                          </td>
                                          <td className="py-2 px-2 text-center font-mono text-zinc-400">
                                            {s.second_place_votes}
                                          </td>
                                          <td className="py-2 px-2 text-center font-mono text-zinc-400">
                                            {s.third_place_votes}
                                          </td>
                                          <td className="py-2 px-2 text-center font-mono text-zinc-300">
                                            {s.total_mentions}
                                          </td>
                                        </>
                                      )}
                                      <td className="py-2 pl-2 text-right font-mono text-[11px] text-[#94a3b8]">
                                        {s.stats.goals}G/{s.stats.assists}A ({s.stats.season_games}J)
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="relative max-w-md">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                      <input
                        type="text"
                        value={ballotSearch}
                        onChange={(e) => setBallotSearch(e.target.value)}
                        placeholder="Filtrar por nome do eleitor..."
                        className="w-full rounded-xl border border-[#222e42] bg-[#0b1017] py-2.5 pl-10 pr-4 text-sm text-zinc-100 focus:border-[#3b82f6] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-3">
                      {resultsData.ballots
                        .filter((b) =>
                          ballotSearch.trim()
                            ? b.player_name
                                .toLowerCase()
                                .includes(ballotSearch.trim().toLowerCase())
                            : true
                        )
                        .map((b) => (
                          <div
                            key={b.voter_id}
                            className="gold-card rounded-2xl p-5 space-y-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222e42] pb-2.5">
                              <div className="font-oswald text-lg font-bold text-amber-200">
                                {b.player_name}
                              </div>
                              <div className="text-[11px] font-mono text-[#94a3b8]">
                                {b.voted_at
                                  ? `Enviado em ${new Date(b.voted_at).toLocaleString("pt-BR")}`
                                  : ""}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                              {b.categories.map((cat) => (
                                <div
                                  key={cat.category_id}
                                  className="rounded-xl border border-[#222e42] bg-[#0b1017]/70 p-3 space-y-1.5"
                                >
                                  <div className="text-xs font-bold text-[#60a5fa]">
                                    {cat.category_name}
                                  </div>
                                  <ol className="space-y-1 text-xs">
                                    {cat.picks.map((pk) => (
                                      <li
                                        key={`${cat.category_id}-${pk.rank}`}
                                        className="flex items-center justify-between"
                                      >
                                        <span className="text-zinc-200 truncate">
                                          <span className="font-oswald text-amber-400 mr-1.5">
                                            {pk.rank}º
                                          </span>
                                          {pk.nominee_name}
                                        </span>
                                        <span className="font-mono text-[10px] text-zinc-500 pl-2 shrink-0">
                                          +{pk.points}
                                        </span>
                                      </li>
                                    ))}
                                  </ol>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      {resultsData.ballots.length === 0 && (
                        <div className="gold-card rounded-2xl p-10 text-center text-xs text-zinc-500">
                          Nenhum voto registrado ainda.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
