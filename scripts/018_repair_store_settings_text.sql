-- Run once after migration 017. Repair only text fields containing replacement question marks.
-- Numeric and contact settings are preserved.
UPDATE store_settings
SET tagline = 'Thời trang tối giản từ chất liệu tự nhiên. Thiết kế tại Sài Gòn, may thủ công bởi những người thợ Việt.'
WHERE id = 1 AND tagline LIKE '%?%';

UPDATE store_settings
SET store_address = '180 Cao Lỗ, Phường Chánh Hưng, Hồ Chí Minh, Việt Nam'
WHERE id = 1 AND store_address LIKE '%?%';

UPDATE store_settings
SET return_policy = 'Khách hàng được hỗ trợ đổi trả trong vòng 30 ngày. Đổi size hoặc trả hàng theo điều kiện áp dụng của cửa hàng.'
WHERE id = 1 AND return_policy LIKE '%?%';
