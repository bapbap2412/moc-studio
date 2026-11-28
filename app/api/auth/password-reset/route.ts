import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { RowDataPacket } from "mysql2/promise";
import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { isSameOriginRequest } from "@/lib/request-security";
import { EMAIL_REGEX } from "@/lib/admin-server";

export const runtime = "nodejs";
const genericMessage = "Nếu email thuộc tài khoản MỘC, hướng dẫn đặt lại mật khẩu sẽ được gửi trong ít phút.";
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const requestCounts = new Map<string, number[]>();

function rateLimited(request: Request) {
  const key = request.headers.get("x-real-ip")?.trim() || request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (requestCounts.get(key) ?? []).filter((time) => now - time < 15 * 60_000);
  if (recent.length >= 5) return true;
  recent.push(now);
  if (!requestCounts.has(key) && requestCounts.size >= 5000) {
    const oldestKey = requestCounts.keys().next().value;
    if (oldestKey) requestCounts.delete(oldestKey);
  }
  requestCounts.set(key, recent);
  return false;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ message: "Yêu cầu không hợp lệ." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return NextResponse.json({ message: "Yêu cầu quá lớn." }, { status: 413 });
  try {
    const body = await request.json() as { action?: unknown; email?: unknown; token?: unknown; password?: unknown };
    if (body.action === "request") {
      if (rateLimited(request)) return NextResponse.json({ message: "Bạn đã yêu cầu quá nhiều lần. Hãy thử lại sau 15 phút." }, { status: 429 });
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!EMAIL_REGEX.test(email) || email.length > 255) return NextResponse.json({ message: genericMessage });
      const mailKey = process.env.RESEND_API_KEY?.trim();
      const sender = process.env.EMAIL_FROM?.trim();
      if (!mailKey || !sender) return NextResponse.json({ message: "Cửa hàng chưa cấu hình dịch vụ gửi email." }, { status: 503 });

      const [users] = await pool.execute<RowDataPacket[]>(
        "SELECT id FROM users WHERE email = ? AND role = 'customer' AND is_active = 1 LIMIT 1",
        [email],
      );
      if (users.length) {
        const token = randomBytes(32).toString("base64url");
        const userId = String(users[0].id);
        await pool.execute("DELETE FROM password_reset_tokens WHERE user_id = ? OR expires_at <= NOW()", [userId]);
        await pool.execute(
          "INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))",
          [tokenHash(token), userId],
        );
        const siteUrl = process.env.SITE_URL?.trim();
        if (!siteUrl) return NextResponse.json({ message: "Cửa hàng chưa cấu hình địa chỉ website." }, { status: 503 });
        const resetUrl = new URL(`/quen-mat-khau?token=${encodeURIComponent(token)}`, siteUrl).toString();
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${mailKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: sender,
            to: [email],
            subject: "Đặt lại mật khẩu MỘC Studio",
            html: `<p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản MỘC Studio.</p><p><a href="${resetUrl}">Đặt mật khẩu mới</a></p><p>Liên kết có hiệu lực trong 30 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          await pool.execute("DELETE FROM password_reset_tokens WHERE token_hash = ?", [tokenHash(token)]);
          console.error("Password reset email provider returned:", response.status);
        }
      }
      return NextResponse.json({ message: genericMessage });
    }

    if (body.action === "reset") {
      const token = typeof body.token === "string" ? body.token : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return NextResponse.json({ message: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn." }, { status: 400 });
      if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) return NextResponse.json({ message: "Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte." }, { status: 400 });

      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [rows] = await conn.execute<RowDataPacket[]>(
          `SELECT user_id FROM password_reset_tokens WHERE token_hash = ? AND expires_at > NOW() FOR UPDATE`,
          [tokenHash(token)],
        );
        if (!rows.length) {
          await conn.rollback();
          return NextResponse.json({ message: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn." }, { status: 400 });
        }
        const passwordHash = await bcrypt.hash(password, 12);
        await conn.execute("UPDATE users SET password_hash = ? WHERE id = ? AND role = 'customer'", [passwordHash, rows[0].user_id]);
        await conn.execute("DELETE FROM password_reset_tokens WHERE user_id = ?", [rows[0].user_id]);
        await conn.commit();
        return NextResponse.json({ message: "Mật khẩu đã được cập nhật. Bạn có thể đăng nhập." });
      } catch (error) {
        await conn.rollback();
        throw error;
      } finally {
        conn.release();
      }
    }
    return NextResponse.json({ message: "Yêu cầu không hợp lệ." }, { status: 400 });
  } catch (error) {
    console.error("Password reset error:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ message: "Không thể xử lý yêu cầu lúc này. Vui lòng thử lại sau." }, { status: 500 });
  }
}
