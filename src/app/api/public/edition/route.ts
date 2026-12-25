import { NextResponse } from "next/server";
import { ensureDb, getActiveEdition, getEditionCategories, mapEdition } from "@/lib/db";
import { computeEditionResults } from "@/lib/results";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const db = await ensureDb();
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");

    const edition = await getActiveEdition(slug);
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada" }, { status: 404 });
    }

    const [categories, allEditionsRes, votersCountRes] = await Promise.all([
      getEditionCategories(edition.id),
      db.execute("SELECT * FROM editions ORDER BY created_at DESC"),
      db.execute({
        sql: `SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN has_voted = 1 THEN 1 ELSE 0 END) AS voted
              FROM voters WHERE edition_id = ?`,
        args: [edition.id],
      }),
    ]);

    const editions = allEditionsRes.rows.map((r) =>
      mapEdition(r as Record<string, unknown>)
    );

    const voterStats = {
      total: Number(votersCountRes.rows[0]?.total ?? 0),
      voted: Number(votersCountRes.rows[0]?.voted ?? 0),
    };

    // Resultados SÓ são expostos publicamente quando status === 'published'
    const results =
      edition.status === "published"
        ? await computeEditionResults(edition.id)
        : null;

    return NextResponse.json({
      edition,
      categories,
      editions: editions.map((e) => ({
        slug: e.slug,
        title: e.title,
        season_name: e.season_name,
        status: e.status,
      })),
      voterStats,
      results,
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    console.error("GET /api/public/edition error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar edição" },
      { status: 500 }
    );
  }
}
