-- Apply after migration 023. Payment state, its history entry, and the email
-- delivery job are written atomically by the payment IPN handlers.
CREATE TABLE IF NOT EXISTS email_outbox (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_key VARCHAR(191) NOT NULL,
  recipient VARCHAR(255) NOT NULL,
  order_code VARCHAR(32) NOT NULL,
  order_status VARCHAR(12) NOT NULL,
  payment_status VARCHAR(10) NOT NULL,
  is_created TINYINT(1) NOT NULL DEFAULT 0,
  status VARCHAR(12) NOT NULL DEFAULT 'pending',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  locked_at DATETIME NULL,
  last_error VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_email_outbox_event_key (event_key),
  KEY idx_email_outbox_delivery (status, available_at, id),
  KEY idx_email_outbox_stale_lock (status, locked_at, attempts)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
