import { createHmac } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";

type RateLimitRow = RowDataPacket & { hit_count: number };

/**
 * A fixed-window limiter backed by the shared SQL database, so counts are
 * consistent across serverless instances. Subjects are HMACed before storage.
 */
export async function consumeRateLimit(input: {
  scope: string;
  subject: string;
  limit: number;
  windowSeconds: number;
}) {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET is required for shared rate limiting.");
  }

  const windowMs = input.windowSeconds * 1000;
  const windowId = Math.floor(Date.now() / windowMs);
  const bucketKey = createHmac("sha256", secret)
    .update(`${input.scope}:${input.subject}:${windowId}`)
    .digest("hex");
  const expiresAt = new Date((windowId + 1) * windowMs + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");

  await pool.execute(
    `INSERT INTO api_rate_limits (bucket_key, hit_count, expires_at)
     VALUES (?, 1, ?)
     ON DUPLICATE KEY UPDATE hit_count = hit_count + 1`,
    [bucketKey, expiresAt],
  );

  const [rows] = await pool.execute<RateLimitRow[]>(
    "SELECT hit_count FROM api_rate_limits WHERE bucket_key = ? LIMIT 1",
    [bucketKey],
  );

  // Opportunistic bounded cleanup keeps expired buckets from accumulating.
  if (Math.random() < 0.01) {
    void pool.execute("DELETE FROM api_rate_limits WHERE expires_at <= UTC_TIMESTAMP() LIMIT 500").catch((error) => {
      console.error("Rate limit cleanup error:", error instanceof Error ? error.name : "Unknown error");
    });
  }

  const hitCount = Number(rows[0]?.hit_count ?? 0);
  return { allowed: hitCount <= input.limit, retryAfterSeconds: input.windowSeconds };
}

export function getClientAddress(request: Request) {
  // On Vercel these headers are set by the trusted edge. Avoid arbitrary
  // forwarded values after the first address, which can be client supplied.
  return request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim()
    || "unknown";
}

export function rateLimitResponse(retryAfterSeconds: number) {
  return Response.json(
    { message: "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau." },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}
