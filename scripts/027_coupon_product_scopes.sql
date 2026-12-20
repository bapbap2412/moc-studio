-- TiDB-compatible coupon targeting and first-order eligibility migration.
-- ADD COLUMN IF NOT EXISTS makes this safe to re-run when a column exists.
ALTER TABLE coupons
  ADD COLUMN IF NOT EXISTS product_type VARCHAR(30) NULL AFTER user_id;

ALTER TABLE coupons
  ADD COLUMN IF NOT EXISTS first_order_only TINYINT(1) NOT NULL DEFAULT 0 AFTER product_type;

INSERT IGNORE INTO coupons
  (code, discount_type, value, min_order_amount, usage_limit, used_count,
   starts_at, ends_at, is_active, product_type)
VALUES ('DONG5', 'percent', 5, 0, NULL, 0, NOW(), DATE_ADD(NOW(), INTERVAL 90 DAY), 1, 'jacket');
