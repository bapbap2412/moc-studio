import { after } from "next/server";
import { NextResponse } from "next/server";
import { handleSePayIpn, type SePayIpn } from "@/lib/payment/sepay";
import { processOrderEmailOutbox } from "@/lib/order-email-outbox";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ success: false, message: "Invalid notification" }, { status: 400 });
  }

  try {
    const result = await handleSePayIpn(request.headers.get("x-secret-key"), payload as SePayIpn);
    if (result.status === 200 && result.body.success && result.body.message !== "Already processed") {
      after(async () => {
        try { await processOrderEmailOutbox(2); }
        catch (error) { console.error("SePay post-response email delivery failed:", error instanceof Error ? error.message : "Unknown error"); }
      });
    }
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error("SePay IPN processing failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ success: false, message: "Unable to process notification" }, { status: 500 });
  }
}
