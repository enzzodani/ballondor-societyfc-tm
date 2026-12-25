import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";
import { ensureDb } from "./db";
import type { PlayerSnapshot } from "./types";

/**
 * Conector estritamente SOMENTE LEITURA para o Supabase do App-fut.
 * Nenhuma operação de escrita (insert/update/delete) é executada no banco do App-fut.
 */
export async function syncPlayersFromAppFut(
  editionId: string,
  seasonId: string
): Promise<{ count: number; source: "supabase" | "seed_file" }> {
  const url = process.env.APPFUT_SUPABASE_URL;
  const secretKey = process.env.APPFUT_SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    // Fallback: recarrega o snapshot inicial salvo localmente em data/seed-2026-2.json
    const seedPath = path.resolve(process.cwd(), "data", "seed-2026-2.json");
    if (!fs.existsSync(seedPath)) {
      throw new Error(
        "APPFUT_SUPABASE_SECRET_KEY não configurada e arquivo seed-2026-2.json não encontrado."
      );
    }
    const raw = JSON.parse(fs.readFileSync(seedPath, "utf8")) as {
      players: Array<Record<string, unknown>>;
    };
    const snapshots: PlayerSnapshot[] = raw.players.map((p) => ({
      edition_id: editionId,
      player_id: String(p.id),
      name: String(p.name),
      icon: p.icon ? String(p.icon) : null,
      goal_sound_url: p.goal_sound_url ? String(p.goal_sound_url) : null,
      rating: Number(p.rating ?? 0),
      created_at: p.created_at ? String(p.created_at) : null,
      first_session_date: p.first_session_date ? String(p.first_session_date) : null,
      prior_sessions: Number(p.prior_sessions ?? 0),
      prior_games: Number(p.prior_games ?? 0),
      season_sessions: Number(p.season_sessions ?? 0),
      season_games: Number(p.season_games ?? 0),
      wins: Number(p.wins ?? 0),
      draws: Number(p.draws ?? 0),
      losses: Number(p.losses ?? 0),
      goals: Number(p.goals ?? 0),
      assists: Number(p.assists ?? 0),
      gk_games: Number(p.gk_games ?? 0),
      clean_sheets: Number(p.clean_sheets ?? 0),
    }));
    await saveSnapshots(editionId, snapshots);
    return { count: snapshots.length, source: "seed_file" };
  }

  const supabase = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Paginated fetch helper (PostgREST limita 1000 linhas por página por padrão)
  async function fetchAll<T>(
    table: string,
    columns: string
  ): Promise<T[]> {
    const pageSize = 1000;
    let from = 0;
    const all: T[] = [];
    while (true) {
      const { data, error } = await supabase
        .from(table)
        .select(columns)
        .range(from, from + pageSize - 1);
      if (error) {
        throw new Error(`Erro ao ler ${table} no App-fut: ${error.message}`);
      }
      if (!data || data.length === 0) break;
      all.push(...(data as T[]));
      if (data.length < pageSize) break;
      from += pageSize;
    }
    return all;
  }

  type DbPlayer = { id: string; name: string; icon: string | null; goal_sound_url: string | null; rating: number | null; created_at: string | null };
  type DbSession = { id: string; season_id: string | null; session_date: string | null };
  type DbMatch = { id: string; session_id: string; score_red: number | null; score_white: number | null };
  type DbLineup = { match_id: string; player_id: string; team: string; is_goalkeeper: boolean | null };
  type DbEvent = { match_id: string; event_type: string; player_id: string | null; assist_player_id: string | null };

  const [players, sessions, matches, lineups, events] = await Promise.all([
    fetchAll<DbPlayer>("players", "id, name, icon, goal_sound_url, rating, created_at"),
    fetchAll<DbSession>("sessions", "id, season_id, session_date"),
    fetchAll<DbMatch>("matches", "id, session_id, score_red, score_white"),
    fetchAll<DbLineup>("match_lineups", "match_id, player_id, team, is_goalkeeper"),
    fetchAll<DbEvent>("match_events", "match_id, event_type, player_id, assist_player_id"),
  ]);

  const sessionMap = new Map<string, DbSession>();
  for (const s of sessions) sessionMap.set(s.id, s);

  const matchMap = new Map<string, DbMatch & { season_id: string | null; session_date: string | null }>();
  for (const m of matches) {
    const s = sessionMap.get(m.session_id);
    if (s) {
      matchMap.set(m.id, { ...m, season_id: s.season_id, session_date: s.session_date });
    }
  }

  type Acc = {
    first_session_date: string | null;
    prior_session_ids: Set<string>;
    prior_games: number;
    season_session_ids: Set<string>;
    season_games: number;
    wins: number;
    draws: number;
    losses: number;
    goals: number;
    assists: number;
    gk_games: number;
    clean_sheets: number;
  };

  const accMap = new Map<string, Acc>();
  const getAcc = (pid: string): Acc => {
    let a = accMap.get(pid);
    if (!a) {
      a = {
        first_session_date: null,
        prior_session_ids: new Set(),
        prior_games: 0,
        season_session_ids: new Set(),
        season_games: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goals: 0,
        assists: 0,
        gk_games: 0,
        clean_sheets: 0,
      };
      accMap.set(pid, a);
    }
    return a;
  };

  for (const ml of lineups) {
    const match = matchMap.get(ml.match_id);
    if (!match) continue;
    const acc = getAcc(ml.player_id);

    if (match.session_date) {
      if (!acc.first_session_date || match.session_date < acc.first_session_date) {
        acc.first_session_date = match.session_date;
      }
    }

    if (match.season_id === seasonId) {
      acc.season_session_ids.add(match.session_id);
      acc.season_games += 1;

      const sr = Number(match.score_red ?? 0);
      const sw = Number(match.score_white ?? 0);
      if (sr === sw) {
        acc.draws += 1;
      } else if (
        (ml.team === "red" && sr > sw) ||
        (ml.team === "white" && sw > sr)
      ) {
        acc.wins += 1;
      } else {
        acc.losses += 1;
      }

      if (ml.is_goalkeeper) {
        acc.gk_games += 1;
        if (
          (ml.team === "red" && sw === 0) ||
          (ml.team === "white" && sr === 0)
        ) {
          acc.clean_sheets += 1;
        }
      }
    } else {
      acc.prior_session_ids.add(match.session_id);
      acc.prior_games += 1;
    }
  }

  for (const ev of events) {
    if (ev.event_type !== "goal") continue;
    const match = matchMap.get(ev.match_id);
    if (!match || match.season_id !== seasonId) continue;

    if (ev.player_id) {
      getAcc(ev.player_id).goals += 1;
    }
    if (ev.assist_player_id) {
      getAcc(ev.assist_player_id).assists += 1;
    }
  }

  const snapshots: PlayerSnapshot[] = [];
  for (const p of players) {
    const acc = accMap.get(p.id);
    if (!acc || acc.season_games === 0) continue;
    snapshots.push({
      edition_id: editionId,
      player_id: p.id,
      name: p.name,
      icon: p.icon ?? null,
      goal_sound_url: p.goal_sound_url ?? null,
      rating: Number(p.rating ?? 0),
      created_at: p.created_at ?? null,
      first_session_date: acc.first_session_date,
      prior_sessions: acc.prior_session_ids.size,
      prior_games: acc.prior_games,
      season_sessions: acc.season_session_ids.size,
      season_games: acc.season_games,
      wins: acc.wins,
      draws: acc.draws,
      losses: acc.losses,
      goals: acc.goals,
      assists: acc.assists,
      gk_games: acc.gk_games,
      clean_sheets: acc.clean_sheets,
    });
  }

  await saveSnapshots(editionId, snapshots);
  return { count: snapshots.length, source: "supabase" };
}

async function saveSnapshots(editionId: string, snapshots: PlayerSnapshot[]) {
  const db = await ensureDb();
  const stmts = [
    { sql: "DELETE FROM player_snapshots WHERE edition_id = ?", args: [editionId] },
    ...snapshots.map((p) => ({
      sql: `INSERT INTO player_snapshots (
              edition_id, player_id, name, icon, goal_sound_url, rating, created_at, first_session_date,
              prior_sessions, prior_games, season_sessions, season_games,
              wins, draws, losses, goals, assists, gk_games, clean_sheets
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        editionId,
        p.player_id,
        p.name,
        p.icon,
        p.goal_sound_url,
        p.rating,
        p.created_at,
        p.first_session_date,
        p.prior_sessions,
        p.prior_games,
        p.season_sessions,
        p.season_games,
        p.wins,
        p.draws,
        p.losses,
        p.goals,
        p.assists,
        p.gk_games,
        p.clean_sheets,
      ],
    })),
  ];
  await db.batch(stmts, "write");
}
