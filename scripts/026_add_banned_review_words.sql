-- Apply after migration 025. Stores the admin-managed review moderation terms.
ALTER TABLE store_settings
  ADD COLUMN banned_review_words TEXT NULL AFTER warranty_policy;

UPDATE store_settings
SET banned_review_words = ''
WHERE banned_review_words IS NULL;
