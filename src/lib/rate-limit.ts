import crypto from "crypto";
import { ensureDb } from "./db";

function hashClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const ip = forwarded?.split(",")[0]?.trim() || realIp?.trim() || "unknown";
  const salt = process.env.SESSION_SECRET || "ballon-rate-limit-salt";
  return crypto
    .createHmac("sha256", salt)
    .update(ip)
    .digest("hex")
    .slice(0, 24);
}

export function buildRateLimitKey(scope: string, request: Request): string {
  return `${scope}:${hashClientIp(request)}`;
}

export async function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const db = await ensureDb();
  const now = Date.now();
  const res = await db.execute({
    sql: "SELECT attempts, window_start FROM rate_limits WHERE key = ? LIMIT 1",
    args: [key],
  });

  if (res.rows.length === 0) {
    return { allowed: true, retryAfterSec: 0 };
  }

  const attempts = Number(res.rows[0].attempts ?? 0);
  const windowStart = Number(res.rows[0].window_start ?? 0);

  if (now - windowStart > windowMs) {
    await db.execute({ sql: "DELETE FROM rate_limits WHERE key = ?", args: [key] });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (attempts >= maxAttempts) {
    const retryAfterSec = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  return { allowed: true, retryAfterSec: 0 };
}

export async function recordFailedAttempt(
  key: string,
  windowMs: number
): Promise<void> {
  const db = await ensureDb();
  const now = Date.now();
  const res = await db.execute({
    sql: "SELECT attempts, window_start FROM rate_limits WHERE key = ? LIMIT 1",
    args: [key],
  });

  if (res.rows.length === 0 || now - Number(res.rows[0].window_start ?? 0) > windowMs) {
    await db.execute({
      sql: `INSERT OR REPLACE INTO rate_limits (key, attempts, window_start)
            VALUES (?, 1, ?)`,
      args: [key, now],
    });
    return;
  }

  const nextAttempts = Number(res.rows[0].attempts ?? 0) + 1;
  await db.execute({
    sql: "UPDATE rate_limits SET attempts = ? WHERE key = ?",
    args: [nextAttempts, key],
  });
}

export async function resetRateLimit(key: string): Promise<void> {
  const db = await ensureDb();
  await db.execute({ sql: "DELETE FROM rate_limits WHERE key = ?", args: [key] });
}
