import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { enqueueOrderEmail } from "@/lib/order-email-outbox";

type PaymentMethod = "ewallet" | "sepay";

export async function confirmOrderPayment(input: {
  code: string;
  method: PaymentMethod;
  amount: number;
  note: string;
}) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      "SELECT id, total, payment_method, payment_status, status, email FROM orders WHERE code = ? LIMIT 1 FOR UPDATE",
      [input.code],
    );
    const order = rows[0];
    if (!order || order.payment_method !== input.method) {
      await connection.rollback();
      return "not_found" as const;
    }
    if (Number(order.total) !== input.amount) {
      await connection.rollback();
      return "amount_mismatch" as const;
    }
    if (order.payment_status === "paid") {
      await connection.commit();
      return "already_paid" as const;
    }
    if (order.payment_status !== "unpaid") {
      await connection.rollback();
      return "not_payable" as const;
    }

    await connection.execute(
      "UPDATE orders SET payment_status = 'paid' WHERE id = ? AND payment_status = 'unpaid'",
      [order.id],
    );
    await connection.execute(
      "INSERT INTO order_status_history (order_id, status, payment_status, note) VALUES (?, ?, 'paid', ?)",
      [order.id, String(order.status), input.note],
    );
    await enqueueOrderEmail(connection, {
      to: String(order.email),
      code: input.code,
      status: String(order.status),
      paymentStatus: "paid",
    }, `payment-paid:${input.method}:${input.code}`);
    await connection.commit();
    return "confirmed" as const;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
