-- Run once. Product-specific body measurement ranges used by the size assistant.
ALTER TABLE products
  ADD COLUMN size_guide JSON NULL AFTER description;
