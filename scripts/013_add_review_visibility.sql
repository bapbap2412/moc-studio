-- Run once after the existing reviews table has been created.
-- Existing customer reviews remain visible when this column is added.
ALTER TABLE reviews
  ADD COLUMN is_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER comment,
  ADD KEY idx_reviews_product_visible_created (product_id, is_visible, created_at),
  ADD KEY idx_reviews_visibility_created (is_visible, created_at);

ALTER TABLE reviews
  ADD CONSTRAINT chk_reviews_visibility CHECK (is_visible IN (0, 1));
