import crypto from "crypto";
import { NextResponse } from "next/server";
import { ensureDb, getActiveEdition, getEditionCategories, getEditionPlayers } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      code?: string;
      votes?: Record<string, string[]>;
    };

    const code = (body.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const submittedVotes = body.votes ?? {};

    if (!code) {
      return NextResponse.json({ error: "Código pessoal obrigatório." }, { status: 400 });
    }

    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const now = Date.now();
    const deadlineMs = new Date(edition.voting_ends_at).getTime();
    if (edition.status !== "voting_open" || now > deadlineMs) {
      return NextResponse.json(
        { error: "O prazo de votação já foi encerrado." },
        { status: 403 }
      );
    }

    const voterRes = await db.execute({
      sql: `SELECT id, player_id, player_name FROM voters
            WHERE edition_id = ?
              AND REPLACE(UPPER(access_code), '-', '') = ?
            LIMIT 1`,
      args: [edition.id, code],
    });
    if (voterRes.rows.length === 0) {
      return NextResponse.json({ error: "Código inválido." }, { status: 404 });
    }

    const voterId = String(voterRes.rows[0].id);
    const voterPlayerId = String(voterRes.rows[0].player_id);

    const [categories, players, eligRes] = await Promise.all([
      getEditionCategories(edition.id),
      getEditionPlayers(edition.id),
      db.execute({
        sql: `SELECT ep.category_id, ep.player_id
              FROM eligible_players ep
              JOIN categories c ON c.id = ep.category_id
              WHERE c.edition_id = ?`,
        args: [edition.id],
      }),
    ]);

    const qualifiedPlayers = players.filter(
      (p) => p.season_games >= edition.min_games_to_be_voted
    );
    const allPlayerIds = new Set(qualifiedPlayers.map((p) => p.player_id));
    const eligMap = new Map<string, Set<string>>();
    for (const r of eligRes.rows) {
      const catId = String(r.category_id);
      const pid = String(r.player_id);
      if (!allPlayerIds.has(pid)) continue;
      const set = eligMap.get(catId) ?? new Set<string>();
      set.add(pid);
      eligMap.set(catId, set);
    }

    const votableCategories = categories.filter((c) => c.kind === "ranked");
    const insertRows: Array<{
      categoryId: string;
      nomineeId: string;
      rank: number;
      points: number;
    }> = [];

    for (const cat of votableCategories) {
      const allowedSet = cat.use_all_players
        ? new Set(allPlayerIds)
        : new Set(eligMap.get(cat.id) ?? []);

      if (!cat.allow_self_vote) {
        allowedSet.delete(voterPlayerId);
      }

      // Se a categoria ainda não tem elegíveis suficientes cadastrados, permite pular
      if (allowedSet.size === 0) {
        continue;
      }

      const requiredPicks = Math.min(cat.max_picks, allowedSet.size);
      const picks = submittedVotes[cat.id];

      if (!Array.isArray(picks) || picks.length !== requiredPicks) {
        return NextResponse.json(
          {
            error: `Na categoria "${cat.name}", selecione exatamente ${requiredPicks} jogador(es).`,
          },
          { status: 400 }
        );
      }

      const seen = new Set<string>();
      for (let i = 0; i < picks.length; i++) {
        const pid = String(picks[i]);
        if (!cat.allow_self_vote && pid === voterPlayerId) {
          return NextResponse.json(
            { error: `Autovoto não é permitido na categoria "${cat.name}".` },
            { status: 400 }
          );
        }
        if (seen.has(pid)) {
          return NextResponse.json(
            { error: `Jogador repetido na categoria "${cat.name}".` },
            { status: 400 }
          );
        }
        if (!allowedSet.has(pid)) {
          return NextResponse.json(
            { error: `Jogador inválido ou inelegível na categoria "${cat.name}".` },
            { status: 400 }
          );
        }
        seen.add(pid);

        const points = cat.points_config[i] ?? 1;
        insertRows.push({
          categoryId: cat.id,
          nomineeId: pid,
          rank: i + 1,
          points,
        });
      }
    }

    const votedAt = new Date().toISOString();
    const stmts = [
      {
        sql: "DELETE FROM votes WHERE edition_id = ? AND voter_id = ?",
        args: [edition.id, voterId],
      },
      ...insertRows.map((r) => ({
        sql: `INSERT INTO votes (id, edition_id, category_id, voter_id, nominee_player_id, rank, points, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          `vt_${crypto.randomUUID()}`,
          edition.id,
          r.categoryId,
          voterId,
          r.nomineeId,
          r.rank,
          r.points,
          votedAt,
        ],
      })),
      {
        sql: "UPDATE voters SET has_voted = 1, voted_at = ? WHERE id = ?",
        args: [votedAt, voterId],
      },
    ];

    await db.batch(stmts, "write");

    return NextResponse.json({
      ok: true,
      votedAt,
      message: "Voto registrado com sucesso! Você pode alterá-lo até o fim do prazo.",
    });
  } catch (err) {
    console.error("POST /api/vote/submit error:", err);
    return NextResponse.json(
      { error: "Erro ao salvar voto." },
      { status: 500 }
    );
  }
}
