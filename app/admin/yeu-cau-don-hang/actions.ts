"use server";

import type { RowDataPacket } from "mysql2/promise";
import { revalidatePath, updateTag } from "next/cache";
import pool from "@/lib/db";
import { recordAdminAudit } from "@/lib/admin-audit";
import { getCurrentAdminSession, type ActionResult, UNAUTHORIZED } from "@/lib/admin-server";
import { getSession } from "@/lib/session";
import { writeInventoryMovement } from "@/lib/inventory";
import { sendOrderEmail } from "@/lib/order-email";

export async function resolveCustomerOrderRequest(formData: FormData): Promise<ActionResult> {
  const admin = await getCurrentAdminSession(await getSession());
  if (!admin) return UNAUTHORIZED;
  const requestId = Number(formData.get("requestId"));
  const decision = String(formData.get("decision") ?? "");
  const adminNote = String(formData.get("adminNote") ?? "").trim();
  if (!Number.isSafeInteger(requestId) || requestId < 1 || !["approved", "rejected"].includes(decision) || adminNote.length > 1000) {
    return { ok: false, message: "Thông tin xử lý không hợp lệ." };
  }

  const conn = await pool.getConnection();
  let notification: { email: string; code: string; status: string; paymentStatus: string } | null = null;
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT r.id, r.order_id, r.request_type, r.status AS request_status,
        o.code, o.status AS order_status, o.payment_status, o.email
       FROM customer_order_requests r JOIN orders o ON o.id = r.order_id
       WHERE r.id = ? FOR UPDATE`, [requestId]);
    const row = rows[0];
    if (!row || row.request_status !== "pending") {
      await conn.rollback();
      return { ok: false, message: "Yêu cầu không tồn tại hoặc đã được xử lý." };
    }
    if (decision === "approved" && row.request_type === "cancel") {
      if (!["pending", "confirmed"].includes(String(row.order_status))) {
        await conn.rollback();
        return { ok: false, message: "Đơn đã chuyển sang giao hàng nên không thể chấp nhận yêu cầu hủy." };
      }
      const [items] = await conn.execute<RowDataPacket[]>("SELECT variant_id, quantity FROM order_items WHERE order_id = ? AND variant_id IS NOT NULL", [row.order_id]);
      for (const item of items) {
        const [variants] = await conn.execute<RowDataPacket[]>("SELECT stock_quantity FROM product_variants WHERE id = ? FOR UPDATE", [item.variant_id]);
        if (!variants[0]) continue;
        const before = Number(variants[0].stock_quantity);
        const after = before + Number(item.quantity);
        await conn.execute("UPDATE product_variants SET stock_quantity = ? WHERE id = ?", [after, item.variant_id]);
        await writeInventoryMovement(conn, String(item.variant_id), before, after, `Khách hủy đơn ${row.code}`, admin.userId);
      }
      await conn.execute("UPDATE orders SET status = 'cancelled' WHERE id = ?", [row.order_id]);
      const note = adminNote || "Cửa hàng đã chấp nhận yêu cầu hủy đơn.";
      await conn.execute("INSERT INTO order_status_history (order_id, status, payment_status, note) VALUES (?, 'cancelled', ?, ?)", [row.order_id, String(row.payment_status), note]);
      notification = { email: String(row.email), code: String(row.code), status: "cancelled", paymentStatus: String(row.payment_status) };
    }
    await conn.execute("UPDATE customer_order_requests SET status = ?, admin_note = ? WHERE id = ?", [decision, adminNote || null, requestId]);
    await conn.commit();
    updateTag("store-products");
    revalidatePath("/admin/yeu-cau-don-hang");
    revalidatePath(`/tai-khoan/don-hang/${row.order_id}`);
    revalidatePath("/tai-khoan");
    if (notification) await sendOrderEmail({ to: notification.email, code: notification.code, status: notification.status, paymentStatus: notification.paymentStatus });
    await recordAdminAudit("order.request", "order", String(row.order_id), { requestId, decision, requestType: row.request_type });
    return { ok: true, message: decision === "approved" ? "Đã chấp nhận yêu cầu." : "Đã từ chối yêu cầu." };
  } catch (error) {
    await conn.rollback();
    console.error("Resolve customer order request error:", error);
    return { ok: false, message: "Không thể xử lý yêu cầu lúc này." };
  } finally { conn.release(); }
}
