import { config } from "dotenv";
import mysql from "mysql2/promise";

config({ path: ".env.local" });

const REQUIRED_CHECKS = [
  "chk_users_role", "chk_users_email", "chk_users_phone", "chk_users_full_name", "chk_users_password_hash", "chk_users_active",
  "chk_addresses_default", "chk_addresses_fields", "chk_addresses_phone",
  "chk_categories_fields", "chk_categories_sort_order", "chk_categories_parent",
  "chk_colors_hex_code", "chk_sizes_fields", "chk_sizes_sort_order",
  "chk_products_name", "chk_products_description", "chk_products_type", "chk_products_gender", "chk_products_status",
  "chk_products_price", "chk_products_flags", "chk_product_images_url",
  "chk_product_images_sort_order", "chk_product_variants_sku", "chk_product_variants_price",
  "chk_product_variants_stock", "chk_carts_single_owner", "chk_carts_session_token", "chk_cart_items_quantity",
  "chk_coupons_code", "chk_coupons_type", "chk_coupons_value", "chk_coupons_limits",
  "chk_coupons_dates", "chk_orders_code", "chk_orders_status", "chk_orders_payment_method",
  "chk_orders_payment_status", "chk_orders_completed_not_unpaid", "chk_orders_amounts", "chk_orders_contact",
  "chk_order_items_snapshot", "chk_order_items_price", "chk_order_items_quantity",
  "chk_reviews_rating", "chk_reviews_comment",
];

const REQUIRED_INDEXES = ["uq_addresses_single_default", "uq_order_items_variant", "idx_customer_order_request_attachments_request", "idx_customer_order_request_attachments_order_user"];
const REQUIRED_FOREIGN_KEYS = [
  "fk_addresses_user", "fk_categories_parent", "fk_products_category",
  "fk_images_product", "fk_images_color", "fk_variants_product", "fk_variants_color", "fk_variants_size",
  "fk_carts_user", "fk_cart_items_cart", "fk_cart_items_variant",
  "fk_orders_user", "fk_orders_coupon", "fk_order_items_order", "fk_order_items_variant",
  "fk_reviews_product", "fk_reviews_user", "fk_wishlists_user", "fk_wishlists_product",
  "fk_product_colors_product", "fk_product_colors_color", "fk_variants_product_color", "fk_images_product_color",
  "fk_order_status_history_order", "fk_customer_order_requests_order", "fk_customer_order_requests_user",
  "fk_customer_order_request_attachments_request", "fk_customer_order_request_attachments_order", "fk_customer_order_request_attachments_user",
];

function isTiDB(version: string, versionComment: string) {
  return /tidb/i.test(`${version} ${versionComment}`);
}

function parseTiDBVersion(version: string) {
  const parsed = version.match(/-TiDB-v?(\d+)\.(\d+)\.(\d+)/i);
  return parsed ? parsed.slice(1).map(Number) : null;
}

function versionAtLeast(actual: number[], required: number[]) {
  for (let index = 0; index < required.length; index += 1) {
    if ((actual[index] ?? 0) !== required[index]) return (actual[index] ?? 0) > required[index];
  }
  return true;
}

function supportsEnforcedChecks(version: string, versionComment: string) {
  if (isTiDB(version, versionComment)) {
    const parsed = parseTiDBVersion(version);
    return Boolean(parsed && versionAtLeast(parsed, [7, 2, 0]));
  }

  const isMariaDb = /mariadb/i.test(`${version} ${versionComment}`);
  const parsed = isMariaDb
    ? version.match(/(?:^5\.5\.5-)?(\d+)\.(\d+)\.(\d+)(?:-MariaDB)?/i)
    : version.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!parsed) return false;
  const major = Number(parsed[1]);
  const minor = Number(parsed[2]);
  const patch = Number(parsed[3]);
  if (isMariaDb) return major > 10 || (major === 10 && minor >= 3);
  return major > 8 || (major === 8 && (minor > 0 || patch >= 16));
}

function fail(message: string) {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
}

async function main() {
  const databaseOnly = process.argv.includes("--database-only");
  if (!databaseOnly && process.env.NODE_ENV !== "production") {
    throw new Error("Set NODE_ENV=production in the target environment before running this preflight.");
  }

  const databaseRequired = ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME"];
  const productionRequired = [
    "SESSION_SECRET",
    "SITE_URL", "BANK_NAME", "BANK_ACCOUNT_NO", "BANK_ACCOUNT_NAME",
    "VNPAY_ENVIRONMENT", "VNPAY_TMN_CODE", "VNPAY_HASH_SECRET",
    "RESEND_API_KEY", "EMAIL_FROM",
    "BLOB_READ_WRITE_TOKEN", "CRON_SECRET",
  ];
  const required = databaseOnly ? databaseRequired : [...databaseRequired, ...productionRequired];
  const missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length) throw new Error(`Missing production variables: ${missing.join(", ")}`);

  const dbName = process.env.DB_NAME!;
  if (process.env.DB_USER!.toLowerCase() === "root") throw new Error("DB_USER must be a database-scoped application account, not root.");
  if (process.env.DB_PASSWORD === "change-me") throw new Error("DB_PASSWORD still uses the sample value.");
  if (!databaseOnly && (process.env.SESSION_SECRET!.length < 32 || /replace-with|change-me|example/i.test(process.env.SESSION_SECRET!))) {
    throw new Error("SESSION_SECRET must be a unique random value at least 32 characters long.");
  }
  if (!databaseOnly && (process.env.CRON_SECRET!.length < 32 || /replace-with|change-me|example/i.test(process.env.CRON_SECRET!))) {
    throw new Error("CRON_SECRET must be a unique random value at least 32 characters long.");
  }
  if (!databaseOnly && process.env.VNPAY_ENVIRONMENT !== "production") throw new Error("VNPAY_ENVIRONMENT must be production for a production preflight.");

  let siteUrl: URL | null = null;
  if (!databaseOnly) {
    try { siteUrl = new URL(process.env.SITE_URL!); } catch { throw new Error("SITE_URL must be a valid public URL."); }
    if (siteUrl.protocol !== "https:") throw new Error("SITE_URL must use HTTPS.");
    if (/example|your-domain/i.test(siteUrl.hostname)) throw new Error("SITE_URL still uses a placeholder domain.");
  }

  const ca = process.env.DB_SSL_CA?.replace(/\\n/g, "\n").trim();

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: dbName,
    charset: "utf8mb4",
    connectTimeout: 10_000,
    ssl: { ca: ca || undefined, minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  try {
    const [identityRows] = await connection.query<mysql.RowDataPacket[]>("SELECT DATABASE() AS database_name, CURRENT_USER() AS account, VERSION() AS version, @@version_comment AS version_comment");
    const identity = identityRows[0];
    if (identity.database_name !== dbName) throw new Error("Connected database does not match DB_NAME.");
    const version = String(identity.version);
    const versionComment = String(identity.version_comment);
    const tidb = isTiDB(version, versionComment);
    if (String(identity.account).split("@")[0].toLowerCase() === "root") throw new Error("Database resolved the connection to root; use a restricted application account.");
    if (!supportsEnforcedChecks(version, versionComment)) {
      throw new Error("Database must support enforced CHECK constraints: MySQL 8.0.16+, MariaDB 10.3+, or TiDB 7.2+.");
    }
    if (tidb) {
      const parsedTiDBVersion = parseTiDBVersion(version);
      if (!parsedTiDBVersion || !versionAtLeast(parsedTiDBVersion, [8, 5, 0])) {
        throw new Error("TiDB 8.5.0+ is required for generally available foreign key enforcement.");
      }
      const [checkSettingRows] = await connection.query<mysql.RowDataPacket[]>(
        "SELECT @@GLOBAL.tidb_enable_check_constraint AS enabled",
      );
      const checkConstraintsEnabled = String(checkSettingRows[0]?.enabled).toLowerCase();
      if (!["1", "on", "true"].includes(checkConstraintsEnabled)) {
        throw new Error("TiDB CHECK constraints are disabled. Run scripts/010a_tidb_enable_check_constraints.sql, then reconnect.");
      }
    }

    const [grantRows] = await connection.query<mysql.RowDataPacket[]>("SHOW GRANTS");
    const grants = grantRows.map((row) => String(Object.values(row)[0]));
    const hasScopedGrant = grants.some((grant) => grant.includes(`ON \`${dbName}\`.*`) || grant.includes(`ON ${dbName}.*`));
    const hasBroadGrant = grants.some((grant) => grant.includes("ON *.*") && !grant.includes("USAGE ON *.*"));
    if (!hasScopedGrant || hasBroadGrant) throw new Error("Database account must have grants scoped to DB_NAME, without database-wide privileges.");

    const [adminRows] = await connection.execute<mysql.RowDataPacket[]>("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND is_active = 1");
    if (Number(adminRows[0].total) < 1) throw new Error("No active admin account exists in the configured database.");

    const [tableRows] = await connection.execute<mysql.RowDataPacket[]>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = ? AND table_name IN ('orders','coupons','reviews','wishlists','product_variants','product_colors','loyalty_points','password_reset_tokens','store_settings','order_status_history','customer_order_requests','customer_order_request_attachments','api_rate_limits','email_outbox')`,
      [dbName],
    );
    const tables = new Set(tableRows.map((row) => String(row.table_name)));
    const requiredTables = ["orders", "coupons", "reviews", "wishlists", "product_variants", "product_colors", "loyalty_points", "password_reset_tokens", "store_settings", "order_status_history", "customer_order_requests", "customer_order_request_attachments", "api_rate_limits", "email_outbox"];
    const missingTables = requiredTables.filter((table) => !tables.has(table));
    if (missingTables.length) throw new Error(`Missing expected MySQL tables: ${missingTables.join(", ")}. Run migrations 021, 023-024, and 026 for order tracking, shared rate limits, email, and private return attachments.`);

    const [featureColumns] = await connection.execute<mysql.RowDataPacket[]>(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = ? AND ((table_name = 'users' AND column_name IN ('membership_tier','date_of_birth')) OR (table_name = 'coupons' AND column_name IN ('user_id','product_type','first_order_only')) OR (table_name = 'products' AND column_name = 'size_guide') OR (table_name = 'store_settings' AND column_name IN ('warranty_policy','banned_review_words')))`,
      [dbName],
    );
    const columns = new Set(featureColumns.map((row) => `${row.table_name}.${row.column_name}`));
    const missingColumns = ["users.membership_tier", "users.date_of_birth", "coupons.user_id", "coupons.product_type", "coupons.first_order_only", "products.size_guide", "store_settings.warranty_policy", "store_settings.banned_review_words"].filter((name) => !columns.has(name));
    if (missingColumns.length) throw new Error(`Missing feature migration columns; run migrations 016–017, 020, and 025–028: ${missingColumns.join(", ")}`);

    const [adultGuideRows] = await connection.execute<mysql.RowDataPacket[]>(
      `SELECT COUNT(*) AS missing FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE c.slug <> 'tre-em' AND p.product_type IN ('shirt','pants','dress','jacket','skirt')
         AND EXISTS (SELECT 1 FROM product_variants pv JOIN sizes s ON s.id = pv.size_id
           WHERE pv.product_id = p.id AND UPPER(s.name) IN ('S','M','L','XL','XXL'))
         AND (p.size_guide IS NULL OR JSON_LENGTH(p.size_guide) = 0)`,
    );
    const missingAdultGuides = Number(adultGuideRows[0]?.missing ?? 0);
    if (missingAdultGuides) throw new Error(`${missingAdultGuides} adult apparel product(s) have no size guide; run migration 019 or enter the guide in Admin / Products.`);

    const [childrenGuideRows] = await connection.execute<mysql.RowDataPacket[]>(
      `SELECT COUNT(*) AS missing FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE c.slug = 'tre-em' AND p.product_type IN ('shirt','pants','dress','jacket','skirt')
         AND (p.size_guide IS NULL OR JSON_LENGTH(p.size_guide) = 0)`,
    );
    const missingChildrenGuides = Number(childrenGuideRows[0]?.missing ?? 0);
    if (missingChildrenGuides) throw new Error(`${missingChildrenGuides} children's apparel product(s) have no size guide; run migration 022 or enter the guide in Admin / Products.`);

    const [settingRows] = await connection.execute<mysql.RowDataPacket[]>(
      "SELECT tagline, store_address, return_policy, warranty_policy, banned_review_words FROM store_settings WHERE id = 1 LIMIT 1",
    );
    const damagedText = settingRows[0] && [settingRows[0].tagline, settingRows[0].store_address, settingRows[0].return_policy, settingRows[0].warranty_policy, settingRows[0].banned_review_words]
      .some((value) => String(value).includes("\uFFFD") || (String(value).match(/[A-Za-zÀ-ỹ]\?{1,2}[A-Za-zÀ-ỹ]/gu)?.length ?? 0) >= 2);
    if (damagedText) throw new Error("Store settings contain damaged Vietnamese text; apply migration 018_repair_store_settings_text.sql.");

    const [checkRows] = await connection.execute<mysql.RowDataPacket[]>(
      `SELECT constraint_name FROM information_schema.table_constraints
       WHERE table_schema = ? AND constraint_type = 'CHECK'`,
      [dbName],
    );
    const checkNames = new Set(checkRows.map((row) => String(row.constraint_name)));
    const requiredChecks = tidb ? [...REQUIRED_CHECKS, "chk_reviews_visibility"] : REQUIRED_CHECKS;
    const missingChecks = requiredChecks.filter((name) => !checkNames.has(name));
    if (missingChecks.length) {
      throw new Error(`Missing integrity CHECK constraints; run migrations 009-011 and the database-specific review migration: ${missingChecks.join(", ")}`);
    }

    const [indexRows] = await connection.execute<mysql.RowDataPacket[]>(
      `SELECT DISTINCT index_name FROM information_schema.statistics
       WHERE table_schema = ? AND index_name IN ('uq_addresses_single_default','uq_order_items_variant')`,
      [dbName],
    );
    const indexNames = new Set(indexRows.map((row) => String(row.index_name)));
    const missingIndexes = REQUIRED_INDEXES.filter((name) => !indexNames.has(name));
    if (missingIndexes.length) {
      throw new Error(`Missing integrity unique indexes from migration 010: ${missingIndexes.join(", ")}`);
    }

    const [foreignKeyRows] = await connection.execute<mysql.RowDataPacket[]>(
      `SELECT constraint_name FROM information_schema.table_constraints
       WHERE constraint_schema = ? AND constraint_type = 'FOREIGN KEY'`,
      [dbName],
    );
    const foreignKeyNames = new Set(foreignKeyRows.map((row) => String(row.constraint_name)));
    const missingForeignKeys = REQUIRED_FOREIGN_KEYS.filter((name) => !foreignKeyNames.has(name));
    if (missingForeignKeys.length) {
      throw new Error(`Missing schema foreign keys; apply migrations 001, 010 and 021: ${missingForeignKeys.join(", ")}`);
    }

    console.log(`PASS: ${tidb ? "TiDB" : "MySQL-compatible database"} ${identity.version}; database and grants are scoped; ${Number(adminRows[0].total)} admin account(s); required tables and integrity constraints present.`);
  } finally {
    await connection.end();
  }

  if (databaseOnly) return;

  const response = await fetch(siteUrl!, { redirect: "follow", signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`SITE_URL returned HTTP ${response.status}.`);
  if (new URL(response.url).protocol !== "https:") throw new Error("The public site redirected away from HTTPS.");
  console.log(`PASS: ${new URL(response.url).origin} is reachable over HTTPS.`);
  console.log("PASS: required bank and VNPay production variables are present (secret values were not printed).");
}

main().catch((error: unknown) => {
  fail(error instanceof Error ? error.message : "Production preflight failed.");
});
