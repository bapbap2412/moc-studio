"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { getSession } from "@/lib/session";
import { recordAdminAudit } from "@/lib/admin-audit";
import { PRODUCT_TYPES } from "@/lib/product-types";
import type { ProductSizeGuide } from "@/lib/size-types";
import {
  type ActionResult,
  UNAUTHORIZED,
  dbErrorCode,
  executeIfTableExists,
  isAdmin,
  readText,
  slugify,
} from "@/lib/admin-server";

const VALID_GENDERS = ["women", "men", "unisex"];
const VALID_STATUSES = ["draft", "active", "archived"];
const VALID_PRODUCT_TYPES = Object.keys(PRODUCT_TYPES);

type ProductInput = {
  name: string;
  categoryId: number;
  productType: string;
  description: string | null;
  basePrice: number;
  salePrice: number | null;
  gender: string;
  status: string;
  isFeatured: number;
  isNew: number;
  imageUrl: string | null;
  sizeGuide: ProductSizeGuide[];
};

type VariantInput = {
  id?: string;
  colorId: number;
  sizeId: number;
  stockQuantity: number;
};

type ColorImageInput = {
  colorId: number;
  url: string;
};

function parseColorImages(formData: FormData): ColorImageInput[] | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(readText(formData, "color_images_payload"));
  } catch {
    return { error: "Danh sách ảnh theo màu không hợp lệ." };
  }
  if (!Array.isArray(raw) || raw.length > 100) {
    return { error: "Danh sách ảnh theo màu không hợp lệ." };
  }

  const images: ColorImageInput[] = [];
  const seen = new Set<number>();
  for (const item of raw) {
    if (!item || typeof item !== "object") return { error: "Thông tin ảnh theo màu không hợp lệ." };
    const value = item as Record<string, unknown>;
    const colorId = Number(value.colorId);
    const url = typeof value.url === "string" ? value.url.trim() : "";
    if (!Number.isSafeInteger(colorId) || colorId <= 0 || seen.has(colorId)) {
      return { error: "Màu sắc của ảnh bị trùng hoặc không hợp lệ." };
    }
    if (url.length > 1000 || (url && !/^(https?:\/\/|\/)/.test(url))) {
      return { error: "Đường dẫn ảnh theo màu phải bắt đầu bằng http(s):// hoặc /." };
    }
    seen.add(colorId);
    images.push({ colorId, url });
  }
  return images;
}

function parseVariants(formData: FormData): VariantInput[] | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(readText(formData, "variants_payload"));
  } catch {
    return { error: "Danh sách màu sắc, kích cỡ không hợp lệ." };
  }
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 100) {
    return { error: "Vui lòng chọn ít nhất một màu sắc và kích cỡ." };
  }

  const variants: VariantInput[] = [];
  const combinations = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") return { error: "Thông tin biến thể không hợp lệ." };
    const value = item as Record<string, unknown>;
    const colorId = Number(value.colorId);
    const sizeId = Number(value.sizeId);
    const stockQuantity = Number(value.stockQuantity);
    const id = typeof value.id === "string" ? value.id : undefined;
    const key = `${colorId}:${sizeId}`;
    if (!Number.isInteger(colorId) || colorId <= 0 || !Number.isInteger(sizeId) || sizeId <= 0) {
      return { error: "Màu sắc và kích cỡ của biến thể không hợp lệ." };
    }
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 1_000_000) {
      return { error: "Tồn kho mỗi biến thể phải là số nguyên từ 0 đến 1.000.000." };
    }
    if (combinations.has(key)) return { error: "Không thể tạo trùng tổ hợp màu sắc và kích cỡ." };
    combinations.add(key);
    variants.push({ id, colorId, sizeId, stockQuantity });
  }
  return variants;
}

async function insertVariant(
  conn: PoolConnection,
  productId: string,
  productName: string,
  variant: VariantInput,
) {
  const sku = `${slugify(productName).slice(0, 35)}-${variant.colorId}-${variant.sizeId}-${randomUUID().slice(0, 8)}`;
  const id = randomUUID();
  await conn.execute(
    "INSERT IGNORE INTO product_colors (product_id, color_id) VALUES (?, ?)",
    [productId, variant.colorId],
  );
  await conn.execute(
    `INSERT INTO product_variants
      (id, product_id, color_id, size_id, sku, stock_quantity)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, productId, variant.colorId, variant.sizeId, sku, variant.stockQuantity],
  );
  if (variant.stockQuantity > 0) {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT c.name AS color_name, s.name AS size_name FROM product_variants pv
       JOIN colors c ON c.id=pv.color_id JOIN sizes s ON s.id=pv.size_id WHERE pv.id=?`, [id],
    );
    await conn.execute(
      `INSERT INTO inventory_movements (variant_id, sku_snapshot, product_name, color_name, size_name, stock_before, stock_after, reason, admin_user_id)
       VALUES (?, ?, ?, ?, ?, 0, ?, 'Khởi tạo biến thể sản phẩm', ?)`,
      [id, sku, productName, rows[0].color_name, rows[0].size_name, variant.stockQuantity, (await getSession())?.userId ?? null],
    );
  }
}

async function saveVariants(
  conn: PoolConnection,
  productId: string,
  productName: string,
  variants: VariantInput[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT pv.id, pv.color_id, pv.size_id, pv.stock_quantity, pv.sku, p.name AS product_name,
      c.name AS color_name, s.name AS size_name
     FROM product_variants pv JOIN products p ON p.id=pv.product_id
     JOIN colors c ON c.id=pv.color_id JOIN sizes s ON s.id=pv.size_id
     WHERE pv.product_id = ? FOR UPDATE`,
    [productId],
  );
  const existingByCombination = new Map(
    rows.map((row) => [`${Number(row.color_id)}:${Number(row.size_id)}`, String(row.id)]),
  );
  const submittedIds = new Set(variants.flatMap((variant) => variant.id ? [variant.id] : []));
  const existingIds = new Set(rows.map((row) => String(row.id)));
  if (submittedIds.size !== (variants.filter((variant) => variant.id).length) ||
      [...existingIds].some((id) => !submittedIds.has(id))) {
    return { ok: false, error: "Danh sách biến thể đã thay đổi. Vui lòng tải lại trang rồi thử lại." };
  }

  for (const variant of variants) {
    const key = `${variant.colorId}:${variant.sizeId}`;
    const existingId = existingByCombination.get(key);
    if (variant.id) {
      if (existingId !== variant.id) {
        return { ok: false, error: "Biến thể không thuộc sản phẩm này. Vui lòng tải lại trang." };
      }
      await conn.execute(
        "UPDATE product_variants SET stock_quantity = ? WHERE id = ? AND product_id = ?",
        [variant.stockQuantity, variant.id, productId],
      );
      const before = Number(rows.find((row) => String(row.id) === variant.id)?.stock_quantity ?? variant.stockQuantity);
      if (before !== variant.stockQuantity) {
        const prior = rows.find((row) => String(row.id) === variant.id)!;
        await conn.execute(
          `INSERT INTO inventory_movements (variant_id, sku_snapshot, product_name, color_name, size_name, stock_before, stock_after, reason, admin_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Điều chỉnh qua form sản phẩm', ?)`,
          [variant.id, prior.sku, productName, prior.color_name, prior.size_name, before, variant.stockQuantity, (await getSession())?.userId ?? null],
        );
      }
    } else {
      if (existingId) return { ok: false, error: "Tổ hợp màu sắc và kích cỡ đã tồn tại." };
      await insertVariant(conn, productId, productName, variant);
    }
  }
  return { ok: true };
}

function parseProduct(
  formData: FormData,
): { data: ProductInput } | { error: string } {
  const name = readText(formData, "name");
  const categoryId = Number(readText(formData, "category_id"));
  const productType = readText(formData, "product_type");
  const basePrice = Number(readText(formData, "base_price"));
  const saleRaw = readText(formData, "sale_price");
  const salePrice = saleRaw === "" ? null : Number(saleRaw);
  const gender = readText(formData, "gender");
  const status = readText(formData, "status");
  const description = readText(formData, "description");
  const imageUrl = readText(formData, "image_url");
  const parsedSizeGuide = parseProductSizeGuide(formData);
  if ("error" in parsedSizeGuide) return parsedSizeGuide;

  if (!name || name.length > 200) {
    return { error: "Tên sản phẩm là bắt buộc và tối đa 200 ký tự." };
  }
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    return { error: "Vui lòng chọn danh mục." };
  }
  if (!VALID_PRODUCT_TYPES.includes(productType)) {
    return { error: "Loại sản phẩm không hợp lệ." };
  }
  if (!Number.isInteger(basePrice) || basePrice <= 0 || basePrice > 1_000_000_000) {
    return { error: "Giá gốc phải là số nguyên dương (VND)." };
  }
  if (
    salePrice !== null &&
    (!Number.isInteger(salePrice) || salePrice <= 0 || salePrice >= basePrice)
  ) {
    return { error: "Giá khuyến mãi phải lớn hơn 0 và nhỏ hơn giá gốc." };
  }
  if (!VALID_GENDERS.includes(gender)) {
    return { error: "Giới tính không hợp lệ." };
  }
  if (!VALID_STATUSES.includes(status)) {
    return { error: "Trạng thái không hợp lệ." };
  }
  if (description.length > 5000) {
    return { error: "Mô tả tối đa 5000 ký tự." };
  }
  if (
    imageUrl &&
    (imageUrl.length > 1000 || !/^(https?:\/\/|\/)/.test(imageUrl))
  ) {
    return { error: "Đường dẫn ảnh phải bắt đầu bằng http(s):// hoặc /." };
  }

  return {
    data: {
      name,
      categoryId,
      productType,
      description: description || null,
      basePrice,
      salePrice,
      gender,
      status,
      isFeatured: formData.get("is_featured") === "on" ? 1 : 0,
      isNew: formData.get("is_new") === "on" ? 1 : 0,
      imageUrl: imageUrl || null,
      sizeGuide: parsedSizeGuide.data,
    },
  };
}

function parseProductSizeGuide(
  formData: FormData,
): { data: ProductSizeGuide[] } | { error: string } {
  const raw = readText(formData, "size_guide_payload");
  if (!raw) return { data: [] };
  if (raw.length > 20_000) return { error: "Bảng size vượt quá dung lượng cho phép." };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Dữ liệu bảng size không hợp lệ." };
  }
  if (!Array.isArray(parsed) || parsed.length > 20) {
    return { error: "Bảng size không hợp lệ." };
  }

  const seen = new Set<number>();
  const guide: ProductSizeGuide[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") return { error: "Dữ liệu bảng size không hợp lệ." };
    const row = item as Record<string, unknown>;
    const sizeId = Number(row.sizeId);
    if (!Number.isSafeInteger(sizeId) || sizeId <= 0 || seen.has(sizeId)) {
      return { error: "Size trong bảng tư vấn bị trùng hoặc không hợp lệ." };
    }
    seen.add(sizeId);

    const range = (minKey: string, maxKey: string, minimum = 20): [number | null, number | null] | null => {
      const minRaw = row[minKey];
      const maxRaw = row[maxKey];
      if ((minRaw === null || minRaw === undefined || minRaw === "") && (maxRaw === null || maxRaw === undefined || maxRaw === "")) return [null, null];
      const min = minRaw === null || minRaw === undefined || minRaw === "" ? null : Number(minRaw);
      const max = maxRaw === null || maxRaw === undefined || maxRaw === "" ? null : Number(maxRaw);
      if ((min !== null && (!Number.isFinite(min) || min < minimum || min > 250)) ||
          (max !== null && (!Number.isFinite(max) || max < minimum || max > 250)) ||
          (min !== null && max !== null && min > max)) return null;
      return [min, max];
    };

    const height = range("heightMin", "heightMax", 40);
    const weight = range("weightMin", "weightMax", 1);
    const bust = range("bustMin", "bustMax");
    const waist = range("waistMin", "waistMax");
    const hip = range("hipMin", "hipMax");
    if (!height || !weight || !bust || !waist || !hip) return { error: "Số đo không hợp lệ. Chiều cao cần từ 40–250 cm, cân nặng từ 1–250 kg và vòng đo từ 20–250 cm." };
    if ([...height, ...weight, ...bust, ...waist, ...hip].every((value) => value === null)) {
      return { error: "Mỗi dòng bảng size cần có ít nhất một khoảng số đo." };
    }
    guide.push({
      sizeId,
      heightMin: height[0],
      heightMax: height[1],
      weightMin: weight[0],
      weightMax: weight[1],
      bustMin: bust[0],
      bustMax: bust[1],
      waistMin: waist[0],
      waistMax: waist[1],
      hipMin: hip[0],
      hipMax: hip[1],
    });
  }
  return { data: guide };
}

async function uniqueSlug(conn: PoolConnection, name: string, excludeId?: string) {
  const base = slugify(name);
  for (let attempt = 1; attempt <= 50; attempt++) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    const [rows] = await conn.execute<RowDataPacket[]>(
      "SELECT id FROM products WHERE slug = ? AND id <> ? LIMIT 1",
      [candidate, excludeId ?? ""],
    );
    if (rows.length === 0) return candidate;
  }
  return `${base}-${randomUUID().slice(0, 8)}`;
}

async function savePrimaryImage(
  conn: PoolConnection,
  productId: string,
  name: string,
  imageUrl: string | null,
) {
  const [rows] = await conn.execute<RowDataPacket[]>(
    "SELECT id FROM product_images WHERE product_id = ? AND color_id IS NULL ORDER BY sort_order, id LIMIT 1",
    [productId],
  );
  const existingId = rows[0]?.id as number | undefined;

  if (imageUrl && existingId) {
    await conn.execute(
      "UPDATE product_images SET url = ?, alt_text = ? WHERE id = ? AND color_id IS NULL",
      [imageUrl, name, existingId],
    );
  } else if (imageUrl) {
    await conn.execute(
      "INSERT INTO product_images (product_id, color_id, url, alt_text, sort_order) VALUES (?, NULL, ?, ?, 0)",
      [productId, imageUrl, name],
    );
  } else if (existingId) {
    await conn.execute("DELETE FROM product_images WHERE id = ?", [existingId]);
  }
}

async function saveColorImages(
  conn: PoolConnection,
  productId: string,
  productName: string,
  images: ColorImageInput[],
) {
  for (const image of images) {
    if (!image.url) {
      await conn.execute(
        "DELETE FROM product_images WHERE product_id = ? AND color_id = ?",
        [productId, image.colorId],
      );
      continue;
    }

    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM product_images
       WHERE product_id = ? AND color_id = ?
       ORDER BY sort_order, id
       FOR UPDATE`,
      [productId, image.colorId],
    );
    const existingId = rows[0]?.id;
    if (existingId !== undefined) {
      await conn.execute(
        "UPDATE product_images SET url = ?, alt_text = ?, sort_order = 0 WHERE id = ?",
        [image.url, productName, existingId],
      );
    } else {
      await conn.execute(
        `INSERT INTO product_images (product_id, color_id, url, alt_text, sort_order)
         VALUES (?, ?, ?, ?, 0)`,
        [productId, image.colorId, image.url, productName],
      );
    }
  }
}

function revalidateProductPages() {
  updateTag("store-products");
  revalidatePath("/admin/san-pham");
  revalidatePath("/admin");
  revalidatePath("/san-pham");
  revalidatePath("/");
}

function friendlyError(error: unknown, fallback: string): ActionResult {
  const code = dbErrorCode(error);
  if (code === "ER_NO_REFERENCED_ROW_2") {
    return { ok: false, message: "Danh mục, màu sắc hoặc kích cỡ không tồn tại trong dữ liệu." };
  }
  if (code === "ER_DUP_ENTRY") {
    return { ok: false, message: "Sản phẩm bị trùng dữ liệu (slug)." };
  }
  console.error(fallback, error);
  return { ok: false, message: fallback };
}

export async function createProduct(formData: FormData): Promise<ActionResult> {
  if (!(await isAdmin())) return UNAUTHORIZED;

  const parsed = parseProduct(formData);
  if ("error" in parsed) return { ok: false, message: parsed.error };
  const variants = parseVariants(formData);
  if ("error" in variants) return { ok: false, message: variants.error };
  const colorImages = parseColorImages(formData);
  if ("error" in colorImages) return { ok: false, message: colorImages.error };
  const variantColorIds = new Set(variants.map((variant) => variant.colorId));
  if (colorImages.some((image) => !variantColorIds.has(image.colorId))) {
    return { ok: false, message: "Ảnh chỉ được gắn với màu đã chọn cho sản phẩm." };
  }
  const p = parsed.data;
  if (p.sizeGuide.some((row) => !variants.some((variant) => variant.sizeId === row.sizeId))) {
    return { ok: false, message: "Bảng tư vấn chỉ được khai báo cho các size đã chọn." };
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const id = randomUUID();
    const slug = await uniqueSlug(conn, p.name);

    await conn.execute(
      `INSERT INTO products
        (id, category_id, product_type, name, slug, description, size_guide, base_price, sale_price, gender, status, is_featured, is_new)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, p.categoryId, p.productType, p.name, slug, p.description, p.sizeGuide.length ? JSON.stringify(p.sizeGuide) : null, p.basePrice, p.salePrice, p.gender, p.status, p.isFeatured, p.isNew],
    );
    const variantSave = await saveVariants(conn, id, p.name, variants);
    if (!variantSave.ok) {
      await conn.rollback();
      return { ok: false, message: variantSave.error };
    }
    await savePrimaryImage(conn, id, p.name, p.imageUrl);
    await saveColorImages(conn, id, p.name, colorImages);

    await conn.commit();
    revalidateProductPages();
    await recordAdminAudit("product.create", "product", id, { name: p.name });
    return { ok: true, message: `Đã thêm sản phẩm "${p.name}".` };
  } catch (error) {
    await conn.rollback();
    return friendlyError(error, "Không thể thêm sản phẩm. Vui lòng thử lại.");
  } finally {
    conn.release();
  }
}

export async function updateProduct(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  if (!(await isAdmin())) return UNAUTHORIZED;

  const parsed = parseProduct(formData);
  if ("error" in parsed) return { ok: false, message: parsed.error };
  const variants = parseVariants(formData);
  if ("error" in variants) return { ok: false, message: variants.error };
  const colorImages = parseColorImages(formData);
  if ("error" in colorImages) return { ok: false, message: colorImages.error };
  const variantColorIds = new Set(variants.map((variant) => variant.colorId));
  if (colorImages.some((image) => !variantColorIds.has(image.colorId))) {
    return { ok: false, message: "Ảnh chỉ được gắn với màu đã chọn cho sản phẩm." };
  }
  const p = parsed.data;
  if (p.sizeGuide.some((row) => !variants.some((variant) => variant.sizeId === row.sizeId))) {
    return { ok: false, message: "Bảng tư vấn chỉ được khai báo cho các size đã chọn." };
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.execute<RowDataPacket[]>(
      "SELECT name, slug FROM products WHERE id = ? FOR UPDATE",
      [id],
    );
    if (existing.length === 0) {
      await conn.rollback();
      return { ok: false, message: "Sản phẩm không tồn tại hoặc đã bị xóa." };
    }

    const slug =
      existing[0].name === p.name
        ? String(existing[0].slug)
        : await uniqueSlug(conn, p.name, id);

    await conn.execute(
      `UPDATE products SET
        category_id = ?, product_type = ?, name = ?, slug = ?, description = ?, size_guide = ?, base_price = ?, sale_price = ?,
        gender = ?, status = ?, is_featured = ?, is_new = ?
       WHERE id = ?`,
      [p.categoryId, p.productType, p.name, slug, p.description, p.sizeGuide.length ? JSON.stringify(p.sizeGuide) : null, p.basePrice, p.salePrice, p.gender, p.status, p.isFeatured, p.isNew, id],
    );
    const variantSave = await saveVariants(conn, id, p.name, variants);
    if ("error" in variantSave) {
      await conn.rollback();
      return { ok: false, message: variantSave.error };
    }
    await savePrimaryImage(conn, id, p.name, p.imageUrl);
    await saveColorImages(conn, id, p.name, colorImages);

    await conn.commit();
    revalidateProductPages();
    await recordAdminAudit("product.update", "product", id, { name: p.name });
    return { ok: true, message: `Đã cập nhật sản phẩm "${p.name}".` };
  } catch (error) {
    await conn.rollback();
    return friendlyError(error, "Không thể cập nhật sản phẩm. Vui lòng thử lại.");
  } finally {
    conn.release();
  }
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  if (!(await isAdmin())) return UNAUTHORIZED;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Order history keeps product_name/color/size, so detach variants instead of losing orders.
    await conn.execute(
      `UPDATE order_items SET variant_id = NULL
       WHERE variant_id IN (SELECT id FROM product_variants WHERE product_id = ?)`,
      [id],
    );
    await executeIfTableExists(
      conn,
      `DELETE FROM cart_items
       WHERE variant_id IN (SELECT id FROM product_variants WHERE product_id = ?)`,
      [id],
    );
    await conn.execute("DELETE FROM product_variants WHERE product_id = ?", [id]);
    await conn.execute("DELETE FROM product_images WHERE product_id = ?", [id]);
    await executeIfTableExists(conn, "DELETE FROM reviews WHERE product_id = ?", [id]);
    await executeIfTableExists(conn, "DELETE FROM wishlists WHERE product_id = ?", [id]);

    const [result] = await conn.execute("DELETE FROM products WHERE id = ?", [id]);
    if ((result as { affectedRows: number }).affectedRows === 0) {
      await conn.rollback();
      return { ok: false, message: "Sản phẩm không tồn tại hoặc đã bị xóa." };
    }

    await conn.commit();
    revalidateProductPages();
    await recordAdminAudit("product.delete", "product", id);
    return { ok: true, message: "Đã xóa sản phẩm." };
  } catch (error) {
    await conn.rollback();
    if (dbErrorCode(error) === "ER_ROW_IS_REFERENCED_2") {
      return {
        ok: false,
        message:
          "Sản phẩm đang được tham chiếu ở dữ liệu khác. Hãy chuyển trạng thái sang Lưu trữ thay vì xóa.",
      };
    }
    console.error("Delete product error:", error);
    return { ok: false, message: "Không thể xóa sản phẩm. Vui lòng thử lại." };
  } finally {
    conn.release();
  }
}
