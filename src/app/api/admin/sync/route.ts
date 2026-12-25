import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { syncPlayersFromAppFut } from "@/lib/appfut";
import { getActiveEdition } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const res = await syncPlayersFromAppFut(edition.id, edition.season_id);
    return NextResponse.json({
      ok: true,
      count: res.count,
      source: res.source,
    });
  } catch (err) {
    console.error("POST /api/admin/sync error:", err);
    const message = err instanceof Error ? err.message : "Erro ao sincronizar.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
