-- Apply after migration 021. Stores private evidence attached to customer return requests.
CREATE TABLE IF NOT EXISTS customer_order_request_attachments (
  id CHAR(36) NOT NULL,
  request_id BIGINT UNSIGNED NULL,
  order_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  storage_type VARCHAR(8) NOT NULL,
  storage_key VARCHAR(2048) NOT NULL,
  media_type VARCHAR(100) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_customer_order_request_attachments_request (request_id),
  KEY idx_customer_order_request_attachments_order_user (order_id, user_id, created_at),
  CONSTRAINT fk_customer_order_request_attachments_request FOREIGN KEY (request_id) REFERENCES customer_order_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_customer_order_request_attachments_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_customer_order_request_attachments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
