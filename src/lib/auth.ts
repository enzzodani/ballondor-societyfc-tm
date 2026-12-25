import crypto from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "ballon_admin_session";
export const CEREMONY_COOKIE = "ballon_ceremony_session";

function getSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    "ballon-dev-fallback-secret-please-set-in-env"
  );
}

function signToken(role: "admin" | "ceremony", expiresAt: number): string {
  const payload = `${role}.${expiresAt}`;
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined, expectedRole: "admin" | "ceremony"): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [role, expStr, sig] = parts;
  if (role !== expectedRole) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(`${role}.${expStr}`)
    .digest("hex");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  return verifyToken(store.get(ADMIN_COOKIE)?.value, "admin");
}

export async function isCeremonyAuthenticated(): Promise<boolean> {
  const store = await cookies();
  return verifyToken(store.get(CEREMONY_COOKIE)?.value, "ceremony");
}

export async function setRoleSession(role: "admin" | "ceremony"): Promise<void> {
  const store = await cookies();
  const ttlMs = role === "admin" ? 1000 * 60 * 60 * 24 * 7 : 1000 * 60 * 60 * 8;
  const token = signToken(role, Date.now() + ttlMs);
  store.set(role === "admin" ? ADMIN_COOKIE : CEREMONY_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.VERCEL === "1" || process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: Math.floor(ttlMs / 1000),
  });
}

export async function clearRoleSession(role?: "admin" | "ceremony"): Promise<void> {
  const store = await cookies();
  if (!role || role === "admin") {
    store.delete(ADMIN_COOKIE);
  }
  if (!role || role === "ceremony") {
    store.delete(CEREMONY_COOKIE);
  }
}

export function verifyAdminPassword(password: string): boolean {
  const expected =
    process.env.ADMIN_PASSWORD ||
    (process.env.VERCEL === "1" ? "" : "admin2026");
  if (!expected) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyCeremonyPin(pin: string): boolean {
  const expected =
    process.env.CEREMONY_PIN || (process.env.VERCEL === "1" ? "" : "2026");
  if (!expected) return false;
  const a = Buffer.from(pin.trim());
  const b = Buffer.from(expected.trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
