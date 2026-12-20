# TiDB Cloud configuration and migrations

The app connects through the MySQL protocol using `mysql2`. Use TiDB Cloud v8.5.0 or newer: foreign keys became generally available in TiDB 8.5. TiDB does not support stored procedures or triggers, and CHECK constraints are disabled by default. The app's supported TiDB migration path avoids procedures/triggers and enables CHECK enforcement before adding those constraints.

## Connection settings

Copy the endpoint, username, password, and database name from the TiDB Cloud connection dialog into `.env.local` or Vercel Environment Variables:

```dotenv
DB_HOST=<TiDB Cloud host>
DB_PORT=4000
DB_USER=<TiDB Cloud username>
DB_PASSWORD=<database password>
DB_NAME=moc_studio
DB_SSL_CA=
```

TLS is required and the app enforces TLS 1.2 or newer with certificate verification. Leave `DB_SSL_CA` empty when the server certificate chains to a CA trusted by Node.js. If the cluster requires a custom CA, set this variable to the PEM certificate contents, not a local file path. Never commit credentials or the CA private material.

## Fresh database migration order

Run each migration once with a database owner account. Use the least-privileged application user at runtime.

1. Run `001_create_schema.sql` through `008_allow_sepay_payment_method.sql` in order.
2. Run `009_validate_integrity.sql`. Resolve all nonzero counts before continuing.
3. Run `010a_tidb_enable_check_constraints.sql`. Confirm the returned value is `1`. This setting persists at cluster level and requires permission to change global variables.
4. Run `010_enforce_integrity.sql`, then `011_add_user_active_status.sql`.
5. Skip `012_mysql57_integrity_triggers.sql`; it creates triggers, which TiDB does not support.
6. Run `013_add_review_visibility.sql` through `027_coupon_product_scopes.sql` in order. Migration 013 uses a CHECK constraint instead of triggers; migration 023 creates shared rate-limit buckets; migration 024 creates the payment email outbox; migration 025 adds the editable warranty policy; migration 026 adds private customer evidence for return requests; migration 027 adds product-scoped coupons and seeds the jacket offer `DONG5`.

## Apply migration 026 to an existing database

Do not rerun the earlier migrations on an existing store. Open `scripts/026_customer_order_request_attachments.sql` in TiDB Cloud SQL Editor (or your MySQL client), select the same database configured by `DB_NAME`, and execute the whole file once. Confirm the table was created with:

```sql
SHOW TABLES LIKE 'customer_order_request_attachments';
```

Then run `pnpm run check:database` from the project directory to verify the required table, indexes, and foreign keys.

## Apply migration 027 to an existing database

Do not rerun earlier migrations on an existing store. Open `scripts/027_coupon_product_scopes.sql` in TiDB Cloud SQL Editor, select the same database configured by `DB_NAME`, and execute the whole file. It adds any missing coupon columns and creates `DONG5` for 5% off jackets for 90 days. It uses TiDB's `ADD COLUMN IF NOT EXISTS` and does not create triggers. Run `pnpm run check:production` to verify the required coupon columns.

For local MySQL databases that already ran the earlier 027 draft and fail with error 3995 when inserting `DONG5`, use `scripts/027_mysql_coupon_trigger_fix.sql` instead. That file is for MySQL only and updates the existing coupon triggers before inserting the offer.

Do not import a MySQL dump that contains `CREATE PROCEDURE` or `CREATE TRIGGER`; use the migration files above. If a previous attempt partially applied migration 013 and `reviews.is_visible` already exists, do not rerun 013. Check for `chk_reviews_visibility`; if it is missing, add it once with:

```sql
ALTER TABLE reviews
  ADD CONSTRAINT chk_reviews_visibility CHECK (is_visible IN (0, 1));
```

If `010_enforce_integrity.sql` or `011_add_user_active_status.sql` has already completed, do not rerun it. Use the database check below to see which constraints are missing before applying a repair.

## Verify the connected schema

Set the TiDB connection values in `.env.local`, then run:

```sh
pnpm run check:database
```

The command reads `.env.local` and checks the TiDB engine version, TLS connection, CHECK enforcement setting, active admin, required tables/columns, data requirements, named CHECK constraints, indexes, and foreign keys. It prints no credential values. `pnpm run check:production` runs the same database checks plus HTTPS and payment/email/blob/cron production configuration checks.

Official references: [TiDB MySQL compatibility](https://docs.pingcap.com/tidbcloud/mysql-compatibility/), [TiDB CHECK constraints](https://docs.pingcap.com/tidbcloud/constraints/), [TiDB foreign keys](https://docs.pingcap.com/tidbcloud/foreign-key/), [TiDB TLS connections](https://docs.pingcap.com/tidbcloud/secure-connections-to-serverless-clusters/).
