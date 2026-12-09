import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { sendOrderEmail } from "@/lib/order-email";

type OrderEmail = {
  to: string;
  code: string;
  status: string;
  paymentStatus: string;
  created?: boolean;
};

export async function enqueueOrderEmail(connection: PoolConnection, input: OrderEmail, eventKey: string) {
  await connection.execute(
    `INSERT INTO email_outbox (event_key, recipient, order_code, order_status, payment_status, is_created)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE event_key = VALUES(event_key)`,
    [eventKey, input.to, input.code, input.status, input.paymentStatus, input.created ? 1 : 0],
  );
}

export async function processOrderEmailOutbox(batchSize = 10) {
  const connection = await pool.getConnection();
  let claimed: RowDataPacket[] = [];
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query<RowDataPacket[]>(
      `SELECT id, event_key, recipient, order_code, order_status, payment_status, is_created, attempts
       FROM email_outbox
       WHERE (status = 'pending' AND available_at <= NOW())
          OR (status = 'processing' AND locked_at < DATE_SUB(NOW(), INTERVAL 10 MINUTE)
              AND attempts <= 10)
       ORDER BY id LIMIT ? FOR UPDATE`,
      [Math.max(1, Math.min(50, Math.trunc(batchSize)))],
    );
    claimed = rows;
    for (const row of claimed) {
      await connection.execute(
        "UPDATE email_outbox SET status = 'processing', locked_at = NOW(), attempts = attempts + 1 WHERE id = ?",
        [row.id],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  let sent = 0;
  let deferred = 0;
  for (const row of claimed) {
    const attempts = Number(row.attempts) + 1;
    const delivered = await sendOrderEmail({
      to: String(row.recipient),
      code: String(row.order_code),
      status: String(row.order_status),
      paymentStatus: String(row.payment_status),
      created: Number(row.is_created) === 1,
      idempotencyKey: String(row.event_key),
    });
    if (delivered) {
      await pool.execute(
        "UPDATE email_outbox SET status = 'sent', sent_at = NOW(), locked_at = NULL, last_error = NULL WHERE id = ? AND status = 'processing'",
        [row.id],
      );
      sent += 1;
    } else {
      const delaySeconds = Math.min(3600, 30 * 2 ** Math.min(attempts - 1, 7));
      await pool.execute(
        `UPDATE email_outbox
         SET status = ?, available_at = DATE_ADD(NOW(), INTERVAL ? SECOND), locked_at = NULL,
             last_error = 'Email provider unavailable or rejected the request'
         WHERE id = ? AND status = 'processing'`,
        [attempts >= 10 ? "failed" : "pending", delaySeconds, row.id],
      );
      deferred += 1;
    }
  }
  return { claimed: claimed.length, sent, deferred };
}
