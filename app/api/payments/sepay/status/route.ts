import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "customer") {
    return NextResponse.json({ ok: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const orderCode = new URL(request.url).searchParams.get("order")?.trim() ?? "";
  if (!/^MOC[A-Z0-9-]{4,40}$/i.test(orderCode)) {
    return NextResponse.json({ ok: false }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    "SELECT id, payment_status FROM orders WHERE code = ? AND user_id = ? AND payment_method = 'sepay' LIMIT 1",
    [orderCode, session.userId],
  );
  if (!rows[0]) {
    return NextResponse.json({ ok: false }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json(
    { ok: true, orderId: String(rows[0].id), paymentStatus: String(rows[0].payment_status) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
