import crypto from "crypto";
import { NextResponse } from "next/server";
import { isCeremonyAuthenticated } from "@/lib/auth";
import { ensureDb, getActiveEdition } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Escapa célula CSV e previne CSV/Formula Injection ao abrir no Excel/Sheets.
 */
function csvCell(value: unknown): string {
  let str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: Request) {
  // Exige sessão assinada pelo PIN exclusivo da Cerimônia (não acessível nem por outros admins)
  if (!(await isCeremonyAuthenticated())) {
    return NextResponse.json(
      { error: "PIN da cerimônia obrigatório." },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("mode") === "full" ? "full" : "anonymized";

    const db = await ensureDb();
    const edition = await getActiveEdition();
    if (!edition) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const res = await db.execute({
      sql: `SELECT
              v.voter_id,
              vt.player_name AS voter_name,
              vt.voted_at,
              c.slug AS category_slug,
              c.name AS category_name,
              c.display_order,
              v.rank,
              v.points,
              COALESCE(ps.name, v.nominee_player_id) AS nominee_name
            FROM votes v
            JOIN voters vt ON vt.id = v.voter_id
            JOIN categories c ON c.id = v.category_id
            LEFT JOIN player_snapshots ps
              ON ps.edition_id = v.edition_id AND ps.player_id = v.nominee_player_id
            WHERE v.edition_id = ?
            ORDER BY c.display_order ASC, v.voter_id ASC, v.rank ASC`,
      args: [edition.id],
    });

    const rows = res.rows.map((r) => ({
      voter_id: String(r.voter_id),
      voter_name: String(r.voter_name),
      voted_at: r.voted_at ? String(r.voted_at) : "",
      category_slug: String(r.category_slug),
      category_name: String(r.category_name),
      rank: Number(r.rank),
      points: Number(r.points),
      nominee_name: String(r.nominee_name),
    }));

    const lines: string[] = [];

    if (mode === "anonymized") {
      // Embaralha aleatoriamente os IDs dos eleitores para não vazar ordem alfabética/cadastro
      const uniqueVoters = Array.from(new Set(rows.map((r) => r.voter_id)));
      for (let i = uniqueVoters.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [uniqueVoters[i], uniqueVoters[j]] = [uniqueVoters[j], uniqueVoters[i]];
      }
      const anonMap = new Map<string, string>();
      uniqueVoters.forEach((vid, idx) => {
        anonMap.set(vid, `eleitor_${String(idx + 1).padStart(2, "0")}`);
      });

      const anonRows = rows
        .map((r) => ({
          anon_id: anonMap.get(r.voter_id) ?? "eleitor_00",
          category_slug: r.category_slug,
          category_name: r.category_name,
          rank: r.rank,
          points: r.points,
          nominee_name: r.nominee_name,
        }))
        .sort((a, b) => {
          if (a.anon_id !== b.anon_id) return a.anon_id.localeCompare(b.anon_id);
          if (a.category_slug !== b.category_slug)
            return a.category_slug.localeCompare(b.category_slug);
          return a.rank - b.rank;
        });

      lines.push(
        ["voter_anon_id", "category_slug", "category_name", "rank", "points", "nominee_name"].join(
          ","
        )
      );
      for (const r of anonRows) {
        lines.push(
          [
            csvCell(r.anon_id),
            csvCell(r.category_slug),
            csvCell(r.category_name),
            csvCell(r.rank),
            csvCell(r.points),
            csvCell(r.nominee_name),
          ].join(",")
        );
      }
    } else {
      lines.push(
        [
          "voter_name",
          "voted_at",
          "category_slug",
          "category_name",
          "rank",
          "points",
          "nominee_name",
        ].join(",")
      );
      for (const r of rows) {
        lines.push(
          [
            csvCell(r.voter_name),
            csvCell(r.voted_at),
            csvCell(r.category_slug),
            csvCell(r.category_name),
            csvCell(r.rank),
            csvCell(r.points),
            csvCell(r.nominee_name),
          ].join(",")
        );
      }
    }

    const csvContent = "\uFEFF" + lines.join("\r\n");
    const filename =
      mode === "full"
        ? `ballon-${edition.slug}-votos-completo.csv`
        : `ballon-${edition.slug}-votos-anonimizados.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/admin/ceremony/export error:", err);
    return NextResponse.json(
      { error: "Erro ao exportar CSV." },
      { status: 500 }
    );
  }
}
