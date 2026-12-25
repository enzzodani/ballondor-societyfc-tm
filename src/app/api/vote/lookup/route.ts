import { NextResponse } from "next/server";
import { ensureDb, getActiveEdition, getEditionCategories, getEditionPlayers } from "@/lib/db";
import {
  buildRateLimitKey,
  checkRateLimit,
  recordFailedAttempt,
  resetRateLimit,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const LOOKUP_MAX_ATTEMPTS = 10;
const LOOKUP_WINDOW_MS = 15 * 60 * 1000; // 15 minutos

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { code?: string };
    const code = (body.code ?? "").trim().toUpperCase();
    const compactCode = normalizeCode(code);
    if (!compactCode) {
      return NextResponse.json(
        { error: "Informe o seu código pessoal." },
        { status: 400 }
      );
    }

    const rlKey = buildRateLimitKey("vote_lookup", request);
    const rl = await checkRateLimit(rlKey, LOOKUP_MAX_ATTEMPTS, LOOKUP_WINDOW_MS);
    if (!rl.allowed) {
      const mins = Math.ceil(rl.retryAfterSec / 60);
      return NextResponse.json(
        {
          error: `Muitas tentativas inválidas. Tente novamente em cerca de ${mins} minuto(s).`,
        },
        { status: 429 }
      );
    }

    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json(
        { error: "Nenhuma edição ativa encontrada." },
        { status: 404 }
      );
    }

    const voterRes = await db.execute({
      sql: `SELECT * FROM voters
            WHERE edition_id = ?
              AND REPLACE(UPPER(access_code), '-', '') = ?
            LIMIT 1`,
      args: [edition.id, compactCode],
    });

    if (voterRes.rows.length === 0) {
      await recordFailedAttempt(rlKey, LOOKUP_WINDOW_MS);
      return NextResponse.json(
        { error: "Código não encontrado. Confira com o organizador no WhatsApp." },
        { status: 404 }
      );
    }

    await resetRateLimit(rlKey);

    const voterRow = voterRes.rows[0] as Record<string, unknown>;
    const voter = {
      id: String(voterRow.id),
      player_id: String(voterRow.player_id),
      player_name: String(voterRow.player_name),
      has_voted: Boolean(Number(voterRow.has_voted ?? 0)),
      voted_at: voterRow.voted_at ? String(voterRow.voted_at) : null,
    };

    const now = Date.now();
    const deadlineMs = new Date(edition.voting_ends_at).getTime();
    const isOpen = edition.status === "voting_open" && now <= deadlineMs;

    const [categories, players, eligRes, existingVotesRes] = await Promise.all([
      getEditionCategories(edition.id),
      getEditionPlayers(edition.id),
      db.execute({
        sql: `SELECT ep.category_id, ep.player_id
              FROM eligible_players ep
              JOIN categories c ON c.id = ep.category_id
              WHERE c.edition_id = ?`,
        args: [edition.id],
      }),
      db.execute({
        sql: `SELECT category_id, nominee_player_id, rank
              FROM votes
              WHERE edition_id = ? AND voter_id = ?
              ORDER BY rank ASC`,
        args: [edition.id, voter.id],
      }),
    ]);

    const eligMap = new Map<string, Set<string>>();
    for (const r of eligRes.rows) {
      const catId = String(r.category_id);
      const set = eligMap.get(catId) ?? new Set<string>();
      set.add(String(r.player_id));
      eligMap.set(catId, set);
    }

    const eligibleByMinGames = players.filter(
      (p) => p.season_games >= edition.min_games_to_be_voted
    );

    const votableCategories = categories
      .filter((c) => c.kind === "ranked")
      .map((cat) => {
        const customSet = eligMap.get(cat.id);
        let candidates = cat.use_all_players
          ? eligibleByMinGames
          : eligibleByMinGames.filter((p) => customSet?.has(p.player_id));

        // Remove o próprio votante da lista quando autovoto não é permitido
        if (!cat.allow_self_vote) {
          candidates = candidates.filter((p) => p.player_id !== voter.player_id);
        }

        const requiredPicks = Math.min(cat.max_picks, candidates.length);

        return {
          ...cat,
          required_picks: requiredPicks,
          candidates,
        };
      });

    const existingVotes: Record<string, string[]> = {};
    for (const r of existingVotesRes.rows) {
      const catId = String(r.category_id);
      if (!existingVotes[catId]) existingVotes[catId] = [];
      existingVotes[catId].push(String(r.nominee_player_id));
    }

    return NextResponse.json({
      edition,
      voter,
      isOpen,
      serverNow: new Date().toISOString(),
      categories: votableCategories,
      existingVotes,
    });
  } catch (err) {
    console.error("POST /api/vote/lookup error:", err);
    return NextResponse.json(
      { error: "Erro ao validar código." },
      { status: 500 }
    );
  }
}
