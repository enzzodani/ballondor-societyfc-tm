import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  ensureDb,
  getActiveEdition,
  getEditionCategories,
  getEditionPlayers,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const [categories, players, votersRes, eligRes, voteCountsRes] = await Promise.all([
      getEditionCategories(edition.id),
      getEditionPlayers(edition.id),
      db.execute({
        sql: "SELECT * FROM voters WHERE edition_id = ? ORDER BY player_name ASC",
        args: [edition.id],
      }),
      db.execute({
        sql: `SELECT ep.category_id, ep.player_id
              FROM eligible_players ep
              JOIN categories c ON c.id = ep.category_id
              WHERE c.edition_id = ?`,
        args: [edition.id],
      }),
      db.execute({
        sql: `SELECT category_id, COUNT(DISTINCT voter_id) AS voters_count
              FROM votes
              WHERE edition_id = ?
              GROUP BY category_id`,
        args: [edition.id],
      }),
    ]);

    const voters = votersRes.rows.map((r) => ({
      id: String(r.id),
      edition_id: String(r.edition_id),
      player_id: String(r.player_id),
      player_name: String(r.player_name),
      access_code: String(r.access_code),
      invite_sent: Boolean(Number(r.invite_sent ?? 0)),
      invite_sent_at: r.invite_sent_at ? String(r.invite_sent_at) : null,
      has_voted: Boolean(Number(r.has_voted ?? 0)),
      voted_at: r.voted_at ? String(r.voted_at) : null,
    }));

    const eligibility: Record<string, string[]> = {};
    for (const r of eligRes.rows) {
      const catId = String(r.category_id);
      if (!eligibility[catId]) eligibility[catId] = [];
      eligibility[catId].push(String(r.player_id));
    }

    const voteCounts: Record<string, number> = {};
    for (const r of voteCountsRes.rows) {
      voteCounts[String(r.category_id)] = Number(r.voters_count ?? 0);
    }

    return NextResponse.json({
      edition,
      categories,
      players,
      voters,
      eligibility,
      voteCounts,
      hasAppFutSecret: Boolean(
        process.env.APPFUT_SUPABASE_URL && process.env.APPFUT_SUPABASE_SECRET_KEY
      ),
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    console.error("GET /api/admin/overview error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar painel admin." },
      { status: 500 }
    );
  }
}
