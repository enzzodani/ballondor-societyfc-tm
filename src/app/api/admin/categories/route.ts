import crypto from "crypto";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDb, getActiveEdition, mapCategory } from "@/lib/db";

export const dynamic = "force-dynamic";

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function defaultPointsForPicks(maxPicks: number): number[] {
  if (maxPicks === 10) return [15, 12, 10, 8, 7, 5, 4, 3, 2, 1];
  if (maxPicks === 3) return [5, 3, 1];
  return Array.from({ length: maxPicks }, (_, i) => maxPicks - i);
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
      ceremony_top_n?: number;
    };

    const name = (body.name ?? "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "Nome da categoria é obrigatório." },
        { status: 400 }
      );
    }

    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const maxPicks = Math.max(1, Math.min(15, Number(body.max_picks ?? 3)));
    const ceremonyTopN = Math.max(
      1,
      Math.min(15, Number(body.ceremony_top_n ?? Math.max(5, maxPicks)))
    );
    const pointsConfig =
      Array.isArray(body.points_config) && body.points_config.length === maxPicks
        ? body.points_config.map(Number)
        : defaultPointsForPicks(maxPicks);

    const maxOrderRes = await db.execute({
      sql: `SELECT
              COALESCE(MAX(display_order), 0) AS m,
              COALESCE(MAX(ceremony_order), 0) AS cm
            FROM categories WHERE edition_id = ?`,
      args: [edition.id],
    });
    const nextOrder = Number(maxOrderRes.rows[0]?.m ?? 0) + 1;
    const nextCeremonyOrder = Number(maxOrderRes.rows[0]?.cm ?? 0) + 1;

    const id = `cat_${crypto.randomUUID().slice(0, 8)}`;
    const slug = `${slugify(name)}-${id.slice(-4)}`;

    await db.execute({
      sql: `INSERT INTO categories (
              id, edition_id, slug, name, description, kind, max_picks,
              points_config, stat_metric, use_all_players, allow_self_vote,
              display_order, ceremony_order, ceremony_top_n
            ) VALUES (?, ?, ?, ?, ?, 'ranked', ?, ?, NULL, ?, 0, ?, ?, ?)`,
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
        nextCeremonyOrder,
        ceremonyTopN,
      ],
    });

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("POST /api/admin/categories error:", err);
    return NextResponse.json({ error: "Erro ao criar categoria." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      id?: string;
      name?: string;
      description?: string;
      max_picks?: number;
      use_all_players?: boolean;
      ceremony_top_n?: number;
      reorder_ceremony?: string[];
    };

    const db = await ensureDb();

    if (Array.isArray(body.reorder_ceremony) && body.reorder_ceremony.length > 0) {
      const stmts = body.reorder_ceremony.map((catId, idx) => ({
        sql: "UPDATE categories SET ceremony_order = ? WHERE id = ?",
        args: [idx + 1, String(catId)],
      }));
      await db.batch(stmts, "write");
      return NextResponse.json({ ok: true });
    }

    if (!body.id) {
      return NextResponse.json(
        { error: "ID da categoria obrigatório." },
        { status: 400 }
      );
    }

    const catRes = await db.execute({
      sql: "SELECT * FROM categories WHERE id = ? LIMIT 1",
      args: [body.id],
    });
    if (catRes.rows.length === 0) {
      return NextResponse.json({ error: "Categoria não encontrada." }, { status: 404 });
    }
    const existing = mapCategory(catRes.rows[0] as Record<string, unknown>);

    const votesRes = await db.execute({
      sql: "SELECT COUNT(DISTINCT voter_id) AS cnt FROM votes WHERE category_id = ?",
      args: [existing.id],
    });
    const voteCount = Number(votesRes.rows[0]?.cnt ?? 0);

    const nextName = body.name?.trim() || existing.name;
    const nextDesc =
      body.description !== undefined ? body.description.trim() : existing.description;
    const nextCeremonyTopN =
      body.ceremony_top_n !== undefined
        ? Math.max(1, Math.min(15, Number(body.ceremony_top_n)))
        : existing.ceremony_top_n;

    let nextMaxPicks = existing.max_picks;
    let nextPoints = existing.points_config;
    let nextUseAll = existing.use_all_players;

    const wantsMethodChange =
      existing.kind === "ranked" &&
      ((body.max_picks !== undefined && Number(body.max_picks) !== existing.max_picks) ||
        (body.use_all_players !== undefined &&
          Boolean(body.use_all_players) !== existing.use_all_players));

    if (wantsMethodChange) {
      if (voteCount > 0) {
        return NextResponse.json(
          {
            error: `Esta categoria já possui ${voteCount} voto(s) registrado(s). Não é possível alterar o método de votação (Top N ou elegibilidade), apenas nome, descrição e o Top exibido na cerimônia.`,
          },
          { status: 409 }
        );
      }
      if (body.max_picks !== undefined) {
        nextMaxPicks = Math.max(1, Math.min(15, Number(body.max_picks)));
        nextPoints = defaultPointsForPicks(nextMaxPicks);
      }
      if (body.use_all_players !== undefined) {
        nextUseAll = Boolean(body.use_all_players);
      }
    }

    await db.execute({
      sql: `UPDATE categories
            SET name = ?, description = ?, max_picks = ?, points_config = ?,
                use_all_players = ?, ceremony_top_n = ?
            WHERE id = ?`,
      args: [
        nextName,
        nextDesc,
        nextMaxPicks,
        JSON.stringify(nextPoints),
        nextUseAll ? 1 : 0,
        nextCeremonyTopN,
        existing.id,
      ],
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/admin/categories error:", err);
    return NextResponse.json(
      { error: "Erro ao atualizar categoria." },
      { status: 500 }
    );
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
