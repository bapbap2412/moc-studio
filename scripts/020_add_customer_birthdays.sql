-- Run once after migration 019. Existing customers can add their birthday later
-- from their account profile; no date is inferred for existing records.
ALTER TABLE users
  ADD COLUMN date_of_birth DATE NULL AFTER phone;
