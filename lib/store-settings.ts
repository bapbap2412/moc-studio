import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { dbErrorCode } from "@/lib/admin-server";
import { readTextSetting } from "@/lib/store-settings-text";
import { unstable_cache } from "next/cache";

export type StoreSettings = {
  tagline: string;
  hotline: string;
  storeAddress: string;
  shippingFee: number;
  freeShippingThreshold: number;
  returnDays: number;
  returnPolicy: string;
  warrantyPolicy: string;
  bannedReviewWords: string;
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  tagline: "Thời trang tối giản từ chất liệu tự nhiên. Thiết kế tại Sài Gòn, may thủ công bởi những người thợ Việt.",
  hotline: "02838505520",
  storeAddress: "180 Cao Lỗ, Phường Chánh Hưng, Hồ Chí Minh, Việt Nam",
  shippingFee: 30_000,
  freeShippingThreshold: 1_000_000,
  returnDays: 30,
  returnPolicy: "Khách hàng được hỗ trợ đổi trả trong vòng 30 ngày. Đổi size hoặc trả hàng theo điều kiện áp dụng của cửa hàng.",
  warrantyPolicy: "Chính sách bảo hành chưa được cập nhật. Vui lòng liên hệ cửa hàng để được tư vấn.",
  bannedReviewWords: "",
};

async function readStoreSettings(): Promise<StoreSettings> {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT tagline, hotline, store_address, shipping_fee, free_shipping_threshold, return_days, return_policy, warranty_policy, banned_review_words FROM store_settings WHERE id=1 LIMIT 1",
    );
    const row = rows[0];
    if (!row) return DEFAULT_STORE_SETTINGS;
    return {
      tagline: readTextSetting(row.tagline, DEFAULT_STORE_SETTINGS.tagline),
      hotline: String(row.hotline),
      storeAddress: readTextSetting(row.store_address, DEFAULT_STORE_SETTINGS.storeAddress),
      shippingFee: Number(row.shipping_fee),
      freeShippingThreshold: Number(row.free_shipping_threshold),
      returnDays: Number(row.return_days),
      returnPolicy: readTextSetting(row.return_policy, DEFAULT_STORE_SETTINGS.returnPolicy),
      warrantyPolicy: readTextSetting(row.warranty_policy, DEFAULT_STORE_SETTINGS.warrantyPolicy),
      bannedReviewWords: readTextSetting(row.banned_review_words, DEFAULT_STORE_SETTINGS.bannedReviewWords),
    };
  } catch (error) {
    if (dbErrorCode(error) === "ER_NO_SUCH_TABLE") return DEFAULT_STORE_SETTINGS;
    if (process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build") {
      console.warn("Store settings database is unavailable during local development/build; using defaults.");
      return DEFAULT_STORE_SETTINGS;
    }
    throw error;
  }
}

const getCachedStoreSettings = unstable_cache(readStoreSettings, ["store-settings-v1"], {
  revalidate: 300,
  tags: ["store-settings"],
});

export async function getStoreSettings(): Promise<StoreSettings> {
  // Keep production builds independent of the database. Static pages that use
  // defaults at build time are revalidated shortly after deployment.
  if (process.env.NEXT_PHASE === "phase-production-build") return readStoreSettings();
  return getCachedStoreSettings();
}
