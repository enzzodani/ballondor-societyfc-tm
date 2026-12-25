import { NextResponse } from "next/server";
import {
  clearRoleSession,
  isAdminAuthenticated,
  isCeremonyAuthenticated,
  setRoleSession,
  verifyAdminPassword,
  verifyCeremonyPin,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const [admin, ceremony] = await Promise.all([
    isAdminAuthenticated(),
    isCeremonyAuthenticated(),
  ]);
  return NextResponse.json({ admin, ceremony });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      role?: "admin" | "ceremony";
      secret?: string;
    };
    const role = body.role ?? "admin";
    const secret = body.secret ?? "";

    if (role === "ceremony") {
      if (!verifyCeremonyPin(secret)) {
        return NextResponse.json(
          { error: "PIN da cerimônia incorreto." },
          { status: 401 }
        );
      }
      await setRoleSession("ceremony");
      return NextResponse.json({ ok: true, role: "ceremony" });
    }

    if (!verifyAdminPassword(secret)) {
      return NextResponse.json(
        { error: "Senha de administrador incorreta." },
        { status: 401 }
      );
    }
    await setRoleSession("admin");
    return NextResponse.json({ ok: true, role: "admin" });
  } catch (err) {
    console.error("POST /api/admin/auth error:", err);
    return NextResponse.json({ error: "Erro na autenticação." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const role = searchParams.get("role") as "admin" | "ceremony" | null;
  await clearRoleSession(role ?? undefined);
  return NextResponse.json({ ok: true });
}
