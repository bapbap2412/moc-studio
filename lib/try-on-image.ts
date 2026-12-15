import { readFile } from "node:fs/promises";
import path from "node:path";
import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { getStoreProductBySlug } from "@/lib/store-products";

const MAX_REMOTE_IMAGE_BYTES = 10 * 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

async function resolveColorImageUrl(productId: string, colorId: number): Promise<string | null> {
  try {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT url
       FROM product_images
       WHERE product_id = ? AND color_id = ?
       ORDER BY sort_order, id
       LIMIT 1`,
      [productId, colorId],
    );
    const url = rows[0]?.url;
    return typeof url === "string" && url.trim() ? url.trim() : null;
  } catch {
    return null;
  }
}

export async function loadProductImageAsset(
  slug: string,
  colorId: number | null,
): Promise<
  | { ok: true; product: NonNullable<Awaited<ReturnType<typeof getStoreProductBySlug>>>; bytes: Buffer; contentType: string }
  | { ok: false; status: number; error: string }
> {
  const product = await getStoreProductBySlug(slug);
  if (!product) {
    return { ok: false, status: 404, error: "Không tìm thấy sản phẩm." };
  }

  let targetUrl = product.imageUrl;
  if (colorId && Number.isInteger(colorId) && colorId > 0) {
    const colorImage = await resolveColorImageUrl(product.id, colorId);
    if (colorImage) targetUrl = colorImage;
  }

  if (targetUrl.startsWith("/")) {
    const publicRoot = path.resolve(process.cwd(), "public");
    const relativePath = targetUrl.replace(/^\/+/, "").split("?")[0];
    const resolved = path.resolve(publicRoot, relativePath);
    if (!resolved.startsWith(publicRoot + path.sep)) {
      return { ok: false, status: 400, error: "Đường dẫn ảnh không hợp lệ." };
    }
    try {
      const bytes = await readFile(resolved);
      const ext = path.extname(resolved).toLowerCase();
      return {
        ok: true,
        product,
        bytes,
        contentType: MIME_BY_EXT[ext] ?? "application/octet-stream",
      };
    } catch {
      return { ok: false, status: 404, error: "Không tìm thấy tệp ảnh sản phẩm." };
    }
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return { ok: false, status: 400, error: "URL ảnh sản phẩm không hợp lệ." };
  }
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    return { ok: false, status: 400, error: "Giao thức ảnh không được hỗ trợ." };
  }

  try {
    const response = await fetch(parsedUrl.toString(), {
      signal: AbortSignal.timeout(10_000),
      cache: "force-cache",
    });
    if (!response.ok) {
      return { ok: false, status: 502, error: "Không tải được ảnh sản phẩm." };
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("image/")) {
      return { ok: false, status: 415, error: "Tài nguyên không phải hình ảnh." };
    }
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_REMOTE_IMAGE_BYTES) {
      return { ok: false, status: 413, error: "Ảnh sản phẩm quá lớn." };
    }
    return {
      ok: true,
      product,
      bytes: Buffer.from(arrayBuffer),
      contentType: contentType.split(";")[0].trim(),
    };
  } catch {
    return { ok: false, status: 502, error: "Lỗi khi tải ảnh sản phẩm." };
  }
}
