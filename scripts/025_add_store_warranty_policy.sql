-- Apply after migration 024. Adds a separate editable warranty policy.
ALTER TABLE store_settings
  ADD COLUMN warranty_policy TEXT NULL AFTER return_policy;

UPDATE store_settings
SET warranty_policy = 'Chính sách bảo hành chưa được cập nhật. Vui lòng liên hệ cửa hàng để được tư vấn.'
WHERE warranty_policy IS NULL;
