import crypto from "crypto";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDb, getActiveEdition } from "@/lib/db";

export const dynamic = "force-dynamic";

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      name?: string;
      description?: string;
      max_picks?: number;
      points_config?: number[];
      use_all_players?: boolean;
    };

    const name = (body.name ?? "").trim();
    if (!name) {
      return NextResponse.json({ error: "Nome da categoria é obrigatório." }, { status: 400 });
    }

    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const maxPicks = Math.max(1, Math.min(15, Number(body.max_picks ?? 3)));
    const pointsConfig =
      Array.isArray(body.points_config) && body.points_config.length === maxPicks
        ? body.points_config.map(Number)
        : maxPicks === 10
        ? [15, 12, 10, 8, 7, 5, 4, 3, 2, 1]
        : maxPicks === 3
        ? [5, 3, 1]
        : Array.from({ length: maxPicks }, (_, i) => maxPicks - i);

    const maxOrderRes = await db.execute({
      sql: "SELECT COALESCE(MAX(display_order), 0) AS m FROM categories WHERE edition_id = ?",
      args: [edition.id],
    });
    const nextOrder = Number(maxOrderRes.rows[0]?.m ?? 0) + 1;

    const id = `cat_${crypto.randomUUID().slice(0, 8)}`;
    const slug = `${slugify(name)}-${id.slice(-4)}`;

    await db.execute({
      sql: `INSERT INTO categories (
              id, edition_id, slug, name, description, kind, max_picks,
              points_config, stat_metric, use_all_players, allow_self_vote, display_order
            ) VALUES (?, ?, ?, ?, ?, 'ranked', ?, ?, NULL, ?, 0, ?)`,
      args: [
        id,
        edition.id,
        slug,
        name,
        (body.description ?? "").trim(),
        maxPicks,
        JSON.stringify(pointsConfig),
        body.use_all_players ? 1 : 0,
        nextOrder,
      ],
    });

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("POST /api/admin/categories error:", err);
    return NextResponse.json({ error: "Erro ao criar categoria." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID da categoria obrigatório." }, { status: 400 });
    }
    const db = await ensureDb();
    await db.execute({ sql: "DELETE FROM categories WHERE id = ?", args: [id] });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/categories error:", err);
    return NextResponse.json({ error: "Erro ao remover categoria." }, { status: 500 });
  }
}
