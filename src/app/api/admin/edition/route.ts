import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { ensureDb, getActiveEdition } from "@/lib/db";
import type { EditionStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: EditionStatus[] = [
  "draft",
  "voting_open",
  "voting_closed",
  "ceremony",
  "published",
];

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      subtitle?: string;
      status?: EditionStatus;
      voting_ends_at?: string;
    };

    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const nextTitle = body.title?.trim() || edition.title;
    const nextSubtitle = body.subtitle !== undefined ? body.subtitle.trim() : edition.subtitle;
    const nextStatus =
      body.status && ALLOWED_STATUSES.includes(body.status)
        ? body.status
        : edition.status;

    let nextDeadline = edition.voting_ends_at;
    if (body.voting_ends_at) {
      const d = new Date(body.voting_ends_at);
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json({ error: "Data de encerramento inválida." }, { status: 400 });
      }
      nextDeadline = d.toISOString();
    }

    await db.execute({
      sql: `UPDATE editions
            SET title = ?, subtitle = ?, status = ?, voting_ends_at = ?
            WHERE id = ?`,
      args: [nextTitle, nextSubtitle, nextStatus, nextDeadline, edition.id],
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/admin/edition error:", err);
    return NextResponse.json({ error: "Erro ao atualizar edição." }, { status: 500 });
  }
}
