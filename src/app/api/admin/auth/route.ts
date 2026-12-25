import { NextResponse } from "next/server";
import {
  clearRoleSession,
  isAdminAuthenticated,
  isCeremonyAuthenticated,
  setRoleSession,
  verifyAdminPassword,
  verifyCeremonyPin,
} from "@/lib/auth";
import {
  buildRateLimitKey,
  checkRateLimit,
  recordFailedAttempt,
  resetRateLimit,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const AUTH_MAX_ATTEMPTS = 5;
const AUTH_WINDOW_MS = 15 * 60 * 1000; // 15 minutos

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

    const rlKey = buildRateLimitKey(`auth_${role}`, request);
    const rl = await checkRateLimit(rlKey, AUTH_MAX_ATTEMPTS, AUTH_WINDOW_MS);
    if (!rl.allowed) {
      const mins = Math.ceil(rl.retryAfterSec / 60);
      return NextResponse.json(
        {
          error: `Muitas tentativas incorretas. Aguarde ${mins} minuto(s) para tentar novamente.`,
        },
        { status: 429 }
      );
    }

    if (role === "ceremony") {
      if (!verifyCeremonyPin(secret)) {
        await recordFailedAttempt(rlKey, AUTH_WINDOW_MS);
        return NextResponse.json(
          { error: "PIN da cerimônia incorreto." },
          { status: 401 }
        );
      }
      await resetRateLimit(rlKey);
      await setRoleSession("ceremony");
      return NextResponse.json({ ok: true, role: "ceremony" });
    }

    if (!verifyAdminPassword(secret)) {
      await recordFailedAttempt(rlKey, AUTH_WINDOW_MS);
      return NextResponse.json(
        { error: "Senha de administrador incorreta." },
        { status: 401 }
      );
    }
    await resetRateLimit(rlKey);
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
