import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      category_id?: string;
      player_id?: string;
      eligible?: boolean;
      mutually_exclusive_category_id?: string;
      remove_category_ids?: string[];
    };

    if (!body.player_id) {
      return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
    }

    const db = await ensureDb();

    if (Array.isArray(body.remove_category_ids) && body.remove_category_ids.length > 0) {
      const stmts = body.remove_category_ids.map((cid) => ({
        sql: "DELETE FROM eligible_players WHERE category_id = ? AND player_id = ?",
        args: [cid, body.player_id!],
      }));
      await db.batch(stmts, "write");
      return NextResponse.json({ ok: true });
    }

    if (!body.category_id || typeof body.eligible !== "boolean") {
      return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
    }

    if (body.eligible) {
      const stmts = [
        {
          sql: "INSERT OR IGNORE INTO eligible_players (category_id, player_id) VALUES (?, ?)",
          args: [body.category_id, body.player_id],
        },
      ];
      if (body.mutually_exclusive_category_id) {
        stmts.push({
          sql: "DELETE FROM eligible_players WHERE category_id = ? AND player_id = ?",
          args: [body.mutually_exclusive_category_id, body.player_id],
        });
      }
      await db.batch(stmts, "write");
    } else {
      await db.execute({
        sql: "DELETE FROM eligible_players WHERE category_id = ? AND player_id = ?",
        args: [body.category_id, body.player_id],
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/admin/eligibility error:", err);
    return NextResponse.json(
      { error: "Erro ao atualizar elegibilidade." },
      { status: 500 }
    );
  }
}
