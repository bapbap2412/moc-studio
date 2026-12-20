
import { NextResponse } from "next/server";
import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { EMAIL_REGEX, PHONE_REGEX } from "@/lib/admin-server";
import { isValidDateOfBirth } from "@/lib/loyalty";
import { consumeRateLimit, getClientAddress, rateLimitResponse } from "@/lib/shared-rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const addressLimit = await consumeRateLimit({ scope: "auth-register-ip", subject: getClientAddress(request), limit: 8, windowSeconds: 3600 });
    if (!addressLimit.allowed) return rateLimitResponse(addressLimit.retryAfterSeconds);
    const body = await request.json();

    const fullName =
      typeof body.full_name === "string"
        ? body.full_name.trim()
        : "";

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    if (email) {
      const emailLimit = await consumeRateLimit({ scope: "auth-register-email", subject: email, limit: 4, windowSeconds: 3600 });
      if (!emailLimit.allowed) return rateLimitResponse(emailLimit.retryAfterSeconds);
    }

    const phone =
      typeof body.phone === "string"
        ? body.phone.trim()
        : "";

    const dateOfBirth = typeof body.date_of_birth === "string" ? body.date_of_birth.trim() : "";

    const password =
      typeof body.password === "string"
        ? body.password
        : "";

    if (!fullName || !email || !phone || !password) {
      return NextResponse.json(
        { message: "Vui lòng nhập đầy đủ họ tên, email và mật khẩu." },
        { status: 400 }
      );
    }

    if (fullName.length > 120 || email.length > 255) {
      return NextResponse.json(
        { message: "Họ tên hoặc email quá dài." },
        { status: 400 }
      );
    }

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { message: "Email không hợp lệ." },
        { status: 400 }
      );
    }

    if (!PHONE_REGEX.test(phone)) {
      return NextResponse.json(
        { message: "Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng 0." },
        { status: 400 }
      );
    }

    if (dateOfBirth && !isValidDateOfBirth(dateOfBirth)) {
      return NextResponse.json({ message: "Ngày sinh không hợp lệ hoặc đang ở tương lai." }, { status: 400 });
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return NextResponse.json(
        {
          message:
            "Mật khẩu phải có ít nhất 8 ký tự và tối đa 72 byte.",
        },
        { status: 400 }
      );
    }

    const [rows] = await pool.execute(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [email]
    );

    if ((rows as unknown[]).length > 0) {
      return NextResponse.json(
        { message: "Email này đã được đăng ký." },
        { status: 409 }
      );
    }

    const id = randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);

    const connection = await pool.getConnection();
    const welcomeCode = `NEW10-${randomBytes(5).toString("hex").toUpperCase()}`;
    try {
      await connection.beginTransaction();
      await connection.execute(
        `INSERT INTO users
          (id, email, password_hash, full_name, phone, date_of_birth, role)
         VALUES (?, ?, ?, ?, ?, ?, 'customer')`,
        [id, email, passwordHash, fullName, phone, dateOfBirth || null]
      );
      await connection.execute(
        `INSERT INTO coupons
          (user_id, code, discount_type, value, min_order_amount, max_discount, usage_limit,
           used_count, starts_at, ends_at, is_active, first_order_only)
         VALUES (?, ?, 'percent', 10, 0, 100000, 1, 0, NOW(), NULL, 1, 1)`,
        [id, welcomeCode]
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    return NextResponse.json(
      {
        message: `Đăng ký thành công! Mã người mới ${welcomeCode} giảm 10% cho đơn đầu tiên (tối đa 100.000đ). Mã cũng được lưu trong mục voucher tài khoản.`,
        welcomeCode,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Register API error:", error);

    return NextResponse.json(
      { message: "Đăng ký thất bại. Vui lòng thử lại." },
      { status: 500 }
    );
  }
}
