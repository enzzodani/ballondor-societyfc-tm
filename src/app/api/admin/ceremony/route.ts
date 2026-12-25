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

    const [results, votersRes] = await Promise.all([
      computeEditionResults(edition.id),
      db.execute({
        sql: `SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN has_voted = 1 THEN 1 ELSE 0 END) AS voted
              FROM voters WHERE edition_id = ?`,
        args: [edition.id],
      }),
    ]);

    const sortedResults = [...results].sort((a, b) => {
      if (a.category.ceremony_order !== b.category.ceremony_order) {
        return a.category.ceremony_order - b.category.ceremony_order;
      }
      return a.category.display_order - b.category.display_order;
    });

    return NextResponse.json({
      edition,
      voterStats: {
        total: Number(votersRes.rows[0]?.total ?? 0),
        voted: Number(votersRes.rows[0]?.voted ?? 0),
      },
      results: sortedResults,
    });
  } catch (err) {
    console.error("GET /api/admin/ceremony error:", err);
    return NextResponse.json(
      { error: "Erro ao apurar resultados." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  if (!(await isCeremonyAuthenticated())) {
    return NextResponse.json(
      { error: "PIN da cerimônia obrigatório." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      action?: "reveal_category" | "publish_edition" | "set_ceremony_mode";
      category_id?: string;
      is_revealed?: boolean;
    };

    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    if (body.action === "reveal_category" && body.category_id) {
      await db.execute({
        sql: "UPDATE categories SET is_revealed = ? WHERE id = ?",
        args: [body.is_revealed ? 1 : 0, body.category_id],
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "set_ceremony_mode") {
      await db.execute({
        sql: "UPDATE editions SET status = 'ceremony' WHERE id = ?",
        args: [edition.id],
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "publish_edition") {
      await db.batch(
        [
          {
            sql: "UPDATE editions SET status = 'published' WHERE id = ?",
            args: [edition.id],
          },
          {
            sql: "UPDATE categories SET is_revealed = 1 WHERE edition_id = ?",
            args: [edition.id],
          },
        ],
        "write"
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/admin/ceremony error:", err);
    return NextResponse.json(
      { error: "Erro ao atualizar cerimônia." },
      { status: 500 }
    );
  }
}
