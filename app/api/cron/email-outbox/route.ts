import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processOrderEmailOutbox } from "@/lib/order-email-outbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const authorization = request.headers.get("authorization") ?? "";
  const expected = secret ? Buffer.from(`Bearer ${secret}`) : Buffer.alloc(0);
  const provided = Buffer.from(authorization);
  if (!secret || expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await processOrderEmailOutbox(20);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("Email outbox processing failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Email queue could not be processed" }, { status: 500 });
  }
}
