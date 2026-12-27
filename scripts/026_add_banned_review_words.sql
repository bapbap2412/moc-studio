-- TiDB-compatible and safe to run more than once.
-- Keep this as one statement so it can be pasted directly into TiDB Cloud SQL Editor.
ALTER TABLE store_settings
  ADD COLUMN IF NOT EXISTS banned_review_words TEXT NULL;
