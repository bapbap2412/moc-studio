-- MySQL-only repair for databases using the legacy coupon triggers.
-- TiDB does not support triggers; use 027_coupon_product_scopes.sql there.
DROP TRIGGER IF EXISTS trg_ck_coupons_bi;
DROP TRIGGER IF EXISTS trg_ck_coupons_bu;
DELIMITER $$
CREATE TRIGGER trg_ck_coupons_bi BEFORE INSERT ON coupons FOR EACH ROW
BEGIN
  IF (BINARY NEW.code <> BINARY UPPER(NEW.code)
      OR NEW.code NOT REGEXP '^[A-Z0-9_-]{3,30}$'
      OR BINARY NEW.discount_type NOT IN (BINARY 'percent', BINARY 'fixed')
      OR NEW.value NOT BETWEEN 1 AND 1000000000
      OR (NEW.discount_type = 'percent' AND NEW.value > 100)
      OR NEW.min_order_amount > 1000000000
      OR (NEW.max_discount IS NOT NULL AND NEW.max_discount NOT BETWEEN 1 AND 1000000000)
      OR (NEW.usage_limit IS NOT NULL AND (NEW.usage_limit = 0 OR NEW.used_count > NEW.usage_limit))
      OR NEW.is_active NOT IN (0, 1)
      OR (NEW.starts_at IS NOT NULL AND NEW.ends_at IS NOT NULL AND NEW.ends_at < NEW.starts_at)) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'coupon integrity rule violated';
  END IF;
END$$
CREATE TRIGGER trg_ck_coupons_bu BEFORE UPDATE ON coupons FOR EACH ROW
BEGIN
  IF (BINARY NEW.code <> BINARY UPPER(NEW.code)
      OR NEW.code NOT REGEXP '^[A-Z0-9_-]{3,30}$'
      OR BINARY NEW.discount_type NOT IN (BINARY 'percent', BINARY 'fixed')
      OR NEW.value NOT BETWEEN 1 AND 1000000000
      OR (NEW.discount_type = 'percent' AND NEW.value > 100)
      OR NEW.min_order_amount > 1000000000
      OR (NEW.max_discount IS NOT NULL AND NEW.max_discount NOT BETWEEN 1 AND 1000000000)
      OR (NEW.usage_limit IS NOT NULL AND (NEW.usage_limit = 0 OR NEW.used_count > NEW.usage_limit))
      OR NEW.is_active NOT IN (0, 1)
      OR (NEW.starts_at IS NOT NULL AND NEW.ends_at IS NOT NULL AND NEW.ends_at < NEW.starts_at)) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'coupon integrity rule violated';
  END IF;
END$$
DELIMITER ;

INSERT IGNORE INTO coupons
  (code, discount_type, value, min_order_amount, usage_limit, used_count,
   starts_at, ends_at, is_active, product_type)
VALUES ('DONG5', 'percent', 5, 0, NULL, 0, NOW(), DATE_ADD(NOW(), INTERVAL 90 DAY), 1, 'jacket');
