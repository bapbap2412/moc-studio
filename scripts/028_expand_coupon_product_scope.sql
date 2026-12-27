-- Apply after migration 027. Allows a coupon to target multiple product types.
ALTER TABLE coupons
  MODIFY COLUMN product_type VARCHAR(255) NULL;
