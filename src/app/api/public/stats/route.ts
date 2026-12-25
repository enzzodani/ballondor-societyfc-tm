import { NextResponse } from "next/server";
import { getActiveEdition, getEditionPlayers } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");
    const edition = await getActiveEdition(slug);
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada" }, { status: 404 });
    }

    const players = await getEditionPlayers(edition.id);
    return NextResponse.json({
      edition: {
        id: edition.id,
        slug: edition.slug,
        title: edition.title,
        season_name: edition.season_name,
        group_name: edition.group_name,
        status: edition.status,
        voting_ends_at: edition.voting_ends_at,
      },
      players,
    });
  } catch (err) {
    console.error("GET /api/public/stats error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar estatísticas" },
      { status: 500 }
    );
  }
}
