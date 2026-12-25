import { NextResponse } from "next/server";
import { isCeremonyAuthenticated } from "@/lib/auth";
import { ensureDb, getActiveEdition } from "@/lib/db";
import { computeEditionResults } from "@/lib/results";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isCeremonyAuthenticated())) {
    return NextResponse.json(
      { error: "PIN da cerimônia obrigatório." },
      { status: 401 }
    );
  }

  try {
    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const [results, votersRes, votesRes] = await Promise.all([
      computeEditionResults(edition.id),
      db.execute({
        sql: `SELECT id, player_id, player_name, has_voted, voted_at
              FROM voters
              WHERE edition_id = ?
              ORDER BY voted_at DESC, player_name ASC`,
        args: [edition.id],
      }),
      db.execute({
        sql: `SELECT
                v.voter_id,
                v.category_id,
                c.name AS category_name,
                c.slug AS category_slug,
                c.display_order,
                v.rank,
                v.points,
                v.nominee_player_id,
                COALESCE(ps.name, v.nominee_player_id) AS nominee_name
              FROM votes v
              JOIN categories c ON c.id = v.category_id
              LEFT JOIN player_snapshots ps
                ON ps.edition_id = v.edition_id AND ps.player_id = v.nominee_player_id
              WHERE v.edition_id = ?
              ORDER BY c.display_order ASC, v.rank ASC`,
        args: [edition.id],
      }),
    ]);

    const votesByVoter = new Map<
      string,
      Record<
        string,
        {
          category_id: string;
          category_name: string;
          category_slug: string;
          picks: Array<{
            rank: number;
            points: number;
            nominee_player_id: string;
            nominee_name: string;
          }>;
        }
      >
    >();

    for (const r of votesRes.rows) {
      const voterId = String(r.voter_id);
      const catId = String(r.category_id);
      let catMap = votesByVoter.get(voterId);
      if (!catMap) {
        catMap = {};
        votesByVoter.set(voterId, catMap);
      }
      if (!catMap[catId]) {
        catMap[catId] = {
          category_id: catId,
          category_name: String(r.category_name),
          category_slug: String(r.category_slug),
          picks: [],
        };
      }
      catMap[catId].picks.push({
        rank: Number(r.rank),
        points: Number(r.points),
        nominee_player_id: String(r.nominee_player_id),
        nominee_name: String(r.nominee_name),
      });
    }

    const totalVoters = votersRes.rows.length;
    const votedRows = votersRes.rows.filter((r) => Boolean(Number(r.has_voted ?? 0)));

    const ballots = votedRows.map((r) => {
      const vid = String(r.id);
      const catMap = votesByVoter.get(vid) ?? {};
      return {
        voter_id: vid,
        player_id: String(r.player_id),
        player_name: String(r.player_name),
        voted_at: r.voted_at ? String(r.voted_at) : null,
        categories: Object.values(catMap),
      };
    });

    return NextResponse.json({
      edition,
      voterStats: {
        total: totalVoters,
        voted: votedRows.length,
      },
      results,
      ballots,
    });
  } catch (err) {
    console.error("GET /api/admin/results error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar resultados." },
      { status: 500 }
    );
  }
}
