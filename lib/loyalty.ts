import { randomBytes } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

const tiers = [
  { name: "Member", threshold: 0, reward: 0, birthdayReward: 100000 },
  { name: "Silver", threshold: 3000, reward: 200000, birthdayReward: 200000 },
  { name: "Gold", threshold: 5000, reward: 300000, birthdayReward: 300000 },
  { name: "Diamond", threshold: 10000, reward: 500000, birthdayReward: 500000 },
] as const;

export function getMembershipTier(points: number) {
  return [...tiers].reverse().find((tier) => points >= tier.threshold) ?? tiers[0];
}

export function isValidDateOfBirth(value: string, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false;
  const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return value <= todayString;
}

export function calculateLoyaltyPoints(subtotal: number, memberDay: boolean) {
  if (!Number.isSafeInteger(subtotal) || subtotal <= 0) return 0;
  return Math.floor(subtotal * (memberDay ? 2 : 1) / 1000);
}

export async function reconcileLoyaltyTier(conn: PoolConnection, userId: string) {
  const [userRows] = await conn.execute<RowDataPacket[]>(
    "SELECT membership_tier FROM users WHERE id = ? AND role = 'customer' FOR UPDATE",
    [userId],
  );
  if (!userRows.length) return { points: 0, tier: tiers[0].name };

  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT COALESCE(SUM(CASE WHEN expires_at > NOW() THEN points ELSE 0 END), 0) AS points
     FROM loyalty_points WHERE user_id = ?`,
    [userId],
  );
  const points = Math.max(0, Number(rows[0]?.points ?? 0));
  const tier = getMembershipTier(points);
  const previousTier = tiers.find((candidate) => candidate.name === String(userRows[0].membership_tier)) ?? tiers[0];
  await conn.execute("UPDATE users SET membership_tier = ? WHERE id = ?", [tier.name, userId]);
  if (tiers.findIndex((candidate) => candidate.name === tier.name) < tiers.findIndex((candidate) => candidate.name === previousTier.name)) {
    await conn.execute("UPDATE coupons SET is_active = 0 WHERE user_id = ? AND used_count = 0 AND code LIKE 'MOC%'", [userId]);
  }
  return { points, tier: tier.name };
}

export async function issueBirthdayVoucher(conn: PoolConnection, userId: string) {
  const [users] = await conn.execute<RowDataPacket[]>(
    `SELECT membership_tier, MONTH(date_of_birth) AS birth_month,
      YEAR(CURDATE()) AS current_year, MONTH(CURDATE()) AS current_month
     FROM users WHERE id = ? AND role = 'customer' AND date_of_birth IS NOT NULL FOR UPDATE`,
    [userId],
  );
  const user = users[0];
  if (!user || Number(user.birth_month) !== Number(user.current_month)) return null;

  const year = Number(user.current_year);
  const prefix = `BD${year}-`;
  const [existing] = await conn.execute<RowDataPacket[]>(
    "SELECT code FROM coupons WHERE user_id = ? AND code LIKE ? LIMIT 1",
    [userId, `${prefix}%`],
  );
  if (existing.length) return String(existing[0].code);

  const tier = tiers.find((candidate) => candidate.name === String(user.membership_tier)) ?? tiers[0];
  const code = `${prefix}${randomBytes(8).toString("hex").toUpperCase()}`;
  await conn.execute(
    `INSERT INTO coupons
      (user_id, code, discount_type, value, min_order_amount, usage_limit, used_count, starts_at, ends_at, is_active)
     VALUES (?, ?, 'fixed', ?, 0, 1, 0, NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), 1)`,
    [userId, code, tier.birthdayReward],
  );
  return code;
}

export async function awardLoyaltyPoints(conn: PoolConnection, orderId: string, userId: string, subtotal: number) {
  await reconcileLoyaltyTier(conn, userId);
  const [orderRows] = await conn.execute<RowDataPacket[]>(
    "SELECT DAYOFMONTH(created_at) AS created_day FROM orders WHERE id = ? LIMIT 1",
    [orderId],
  );
  const points = calculateLoyaltyPoints(subtotal, Number(orderRows[0]?.created_day) === 15);
  if (points <= 0) return;
  const [users] = await conn.execute<RowDataPacket[]>("SELECT membership_tier FROM users WHERE id = ? FOR UPDATE", [userId]);
  if (!users.length) return;
  const [existing] = await conn.execute<RowDataPacket[]>(
    `SELECT e.id FROM loyalty_points e WHERE e.order_id = ? AND e.event_type = 'earned'
     AND NOT EXISTS (SELECT 1 FROM loyalty_points r WHERE r.reversal_of_id = e.id) LIMIT 1`,
    [orderId],
  );
  if (existing.length) return;
  const [balanceRows] = await conn.execute<RowDataPacket[]>(
    `SELECT COALESCE(SUM(CASE WHEN expires_at > NOW() THEN points ELSE 0 END), 0) AS points
     FROM loyalty_points WHERE user_id = ?`,
    [userId],
  );
  const previousPoints = Math.max(0, Number(balanceRows[0]?.points ?? 0));
  const previousTier = getMembershipTier(previousPoints);
  const nextTier = getMembershipTier(previousPoints + points);
  await conn.execute(
    `INSERT INTO loyalty_points (user_id, order_id, event_type, points, expires_at)
     VALUES (?, ?, 'earned', ?, DATE_ADD(NOW(), INTERVAL 365 DAY))`,
    [userId, orderId, points],
  );

  await conn.execute("UPDATE users SET membership_tier = ? WHERE id = ?", [nextTier.name, userId]);
  const previousIndex = tiers.findIndex((tier) => tier.name === previousTier.name);
  const nextIndex = tiers.findIndex((tier) => tier.name === nextTier.name);
  for (let index = previousIndex + 1; index <= nextIndex; index++) {
    const reachedTier = tiers[index];
    if (!reachedTier || reachedTier.reward <= 0) continue;
    const code = `MOC${reachedTier.name.toUpperCase()}${randomBytes(4).toString("hex").toUpperCase()}`;
    await conn.execute(
      `INSERT INTO coupons
        (user_id, code, discount_type, value, min_order_amount, usage_limit, used_count, starts_at, ends_at, is_active)
       VALUES (?, ?, 'fixed', ?, 0, 1, 0, NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), 1)`,
      [userId, code, reachedTier.reward],
    );
  }
}

export async function reverseLoyaltyPoints(conn: PoolConnection, orderId: string, userId: string) {
  const [userRows] = await conn.execute<RowDataPacket[]>("SELECT membership_tier FROM users WHERE id = ? FOR UPDATE", [userId]);
  if (!userRows.length) return;
  const previousTier = tiers.find((tier) => tier.name === String(userRows[0].membership_tier)) ?? tiers[0];
  const [earnedRows] = await conn.execute<RowDataPacket[]>(
    `SELECT e.id, e.points, e.expires_at FROM loyalty_points e
     WHERE e.order_id = ? AND e.user_id = ? AND e.event_type = 'earned' AND e.expires_at > NOW()
       AND NOT EXISTS (SELECT 1 FROM loyalty_points r WHERE r.reversal_of_id = e.id)
     FOR UPDATE`,
    [orderId, userId],
  );
  if (!earnedRows.length) return;
  for (const earned of earnedRows) {
    await conn.execute(
      `INSERT INTO loyalty_points (user_id, order_id, reversal_of_id, event_type, points, expires_at)
       VALUES (?, ?, ?, 'reversed', ?, ?)`,
      [userId, orderId, earned.id, -Math.abs(Number(earned.points)), earned.expires_at],
    );
  }
  const [balanceRows] = await conn.execute<RowDataPacket[]>(
    `SELECT COALESCE(SUM(CASE WHEN expires_at > NOW() THEN points ELSE 0 END), 0) AS points
     FROM loyalty_points WHERE user_id = ?`,
    [userId],
  );
  const points = Math.max(0, Number(balanceRows[0]?.points ?? 0));
  const nextTier = getMembershipTier(points);
  await conn.execute("UPDATE users SET membership_tier = ? WHERE id = ?", [nextTier.name, userId]);
  if (tiers.findIndex((tier) => tier.name === nextTier.name) < tiers.findIndex((tier) => tier.name === previousTier.name)) {
    await conn.execute("UPDATE coupons SET is_active = 0 WHERE user_id = ? AND code LIKE 'MOC%' AND used_count = 0", [userId]);
  }
}
