import crypto from "crypto";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDb, getActiveEdition, getEditionPlayers } from "@/lib/db";

export const dynamic = "force-dynamic";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateAccessCode(): string {
  // 8 caracteres criptograficamente aleatórios (32^8 ≈ 1,1 trilhão de combinações)
  const bytes = crypto.randomBytes(8);
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return `SFC-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      action?: "generate_all" | "add_one" | "regenerate_unsent";
      player_id?: string;
      min_sessions?: number;
    };

    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const players = await getEditionPlayers(edition.id);
    const existingRes = await db.execute({
      sql: "SELECT player_id FROM voters WHERE edition_id = ?",
      args: [edition.id],
    });
    const existingSet = new Set(existingRes.rows.map((r) => String(r.player_id)));

    if (body.action === "regenerate_unsent") {
      const unsentRes = await db.execute({
        sql: "SELECT id FROM voters WHERE edition_id = ? AND invite_sent = 0 AND has_voted = 0",
        args: [edition.id],
      });
      if (unsentRes.rows.length > 0) {
        const stmts = unsentRes.rows.map((r) => ({
          sql: "UPDATE voters SET access_code = ? WHERE id = ?",
          args: [generateAccessCode(), String(r.id)],
        }));
        await db.batch(stmts, "write");
      }
      return NextResponse.json({ ok: true, updated: unsentRes.rows.length });
    }

    if (body.action === "add_one" && body.player_id) {
      const player = players.find((p) => p.player_id === body.player_id);
      if (!player) {
        return NextResponse.json({ error: "Jogador não encontrado." }, { status: 404 });
      }
      if (existingSet.has(player.player_id)) {
        return NextResponse.json({ ok: true, created: 0 });
      }
      await db.execute({
        sql: `INSERT INTO voters (id, edition_id, player_id, player_name, access_code)
              VALUES (?, ?, ?, ?, ?)`,
        args: [
          `vtr_${crypto.randomUUID().slice(0, 10)}`,
          edition.id,
          player.player_id,
          player.name,
          generateAccessCode(),
        ],
      });
      return NextResponse.json({ ok: true, created: 1 });
    }

    // generate_all (com filtro opcional de mínimo de peladas na temporada)
    const minSessions = Math.max(0, Number(body.min_sessions ?? 1));
    const toCreate = players.filter(
      (p) => p.season_sessions >= minSessions && !existingSet.has(p.player_id)
    );

    if (toCreate.length > 0) {
      const stmts = toCreate.map((p) => ({
        sql: `INSERT INTO voters (id, edition_id, player_id, player_name, access_code)
              VALUES (?, ?, ?, ?, ?)`,
        args: [
          `vtr_${crypto.randomUUID().slice(0, 10)}`,
          edition.id,
          p.player_id,
          p.name,
          generateAccessCode(),
        ],
      }));
      await db.batch(stmts, "write");
    }

    return NextResponse.json({ ok: true, created: toCreate.length });
  } catch (err) {
    console.error("POST /api/admin/voters error:", err);
    return NextResponse.json({ error: "Erro ao gerar eleitores." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      voter_id?: string;
      invite_sent?: boolean;
      regenerate_code?: boolean;
    };

    if (!body.voter_id) {
      return NextResponse.json({ error: "voter_id obrigatório." }, { status: 400 });
    }

    const db = await ensureDb();

    if (body.regenerate_code) {
      const nextCode = generateAccessCode();
      await db.execute({
        sql: "UPDATE voters SET access_code = ? WHERE id = ?",
        args: [nextCode, body.voter_id],
      });
      return NextResponse.json({ ok: true, access_code: nextCode });
    }

    if (typeof body.invite_sent === "boolean") {
      await db.execute({
        sql: "UPDATE voters SET invite_sent = ?, invite_sent_at = ? WHERE id = ?",
        args: [
          body.invite_sent ? 1 : 0,
          body.invite_sent ? new Date().toISOString() : null,
          body.voter_id,
        ],
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Nada para atualizar." }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/admin/voters error:", err);
    return NextResponse.json({ error: "Erro ao atualizar eleitor." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const voterId = searchParams.get("id");
    if (!voterId) {
      return NextResponse.json({ error: "id obrigatório." }, { status: 400 });
    }
    const db = await ensureDb();
    await db.execute({ sql: "DELETE FROM voters WHERE id = ?", args: [voterId] });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/voters error:", err);
    return NextResponse.json({ error: "Erro ao remover eleitor." }, { status: 500 });
  }
}
