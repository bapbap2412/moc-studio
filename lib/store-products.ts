import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import {
  categories,
  colors,
  getColor,
  getSize,
  sizes,
  products as sampleProducts,
  type Product,
  type ProductFilters,
  type ProductType,
} from "@/lib/data";
import { PRODUCT_TYPES } from "@/lib/product-types";
import type { Category, Color, Size } from "@/lib/data";
import { parseSizeGuide } from "@/lib/size-recommendation";
import { unstable_cache } from "next/cache";

const PRODUCT_SELECT = `SELECT p.id, p.category_id, p.product_type, p.name, p.slug, p.description, p.size_guide,
  p.material, p.care_instructions, p.base_price, p.sale_price, p.gender,
  p.is_featured, p.is_new,
  (SELECT AVG(r.rating) FROM reviews r WHERE r.product_id = p.id AND r.is_visible = 1) AS review_rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id AND r.is_visible = 1) AS review_count,
  (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id AND pi.color_id IS NULL ORDER BY pi.sort_order, pi.id LIMIT 1) AS image_url
 FROM products p`;

const VARIANT_SELECT = `SELECT pv.id, pv.product_id, pv.color_id, pv.size_id, pv.sku, pv.stock_quantity,
  c.name AS color_name, c.hex_code, s.name AS size_name, s.sort_order
 FROM product_variants pv
 JOIN colors c ON c.id = pv.color_id
 JOIN sizes s ON s.id = pv.size_id`;

function mapStoreProductRows(
  rows: ProductRow[],
  variantRows: RowDataPacket[],
  colorImageRows: RowDataPacket[] = [],
): Product[] {
  const variantsByProduct = new Map<string, Product["variants"]>();
  const variantsRowsByProduct = new Map<string, RowDataPacket[]>();
  const colorImageUrlsByProduct = new Map<string, Record<number, string>>();
  for (const row of variantRows) {
    const productId = String(row.product_id);
    const variants = variantsByProduct.get(productId) ?? [];
    variants.push({
      id: String(row.id),
      colorId: Number(row.color_id),
      sizeId: Number(row.size_id),
      sku: String(row.sku),
      stockQuantity: Number(row.stock_quantity),
    });
    variantsByProduct.set(productId, variants);
    const productRows = variantsRowsByProduct.get(productId) ?? [];
    productRows.push(row);
    variantsRowsByProduct.set(productId, productRows);
  }
  for (const row of colorImageRows) {
    const productId = String(row.product_id);
    const colorImageUrls = colorImageUrlsByProduct.get(productId) ?? {};
    const colorId = Number(row.color_id);
    if (!colorImageUrls[colorId]) colorImageUrls[colorId] = String(row.url);
    colorImageUrlsByProduct.set(productId, colorImageUrls);
  }

  return rows.map((row) => {
    const productId = String(row.id);
    const variants = variantsByProduct.get(productId) ?? [];
    const productVariantRows = variantsRowsByProduct.get(productId) ?? [];
    const validType = Object.prototype.hasOwnProperty.call(PRODUCT_TYPES, row.product_type)
      ? row.product_type as ProductType
      : "other";
    return {
      id: productId,
      categoryId: Number(row.category_id),
      productType: validType,
      name: row.name,
      slug: row.slug,
      description: row.description ?? "",
      material: row.material ?? "",
      careInstructions: row.care_instructions ?? "",
      basePrice: Number(row.base_price),
      salePrice: row.sale_price === null ? null : Number(row.sale_price),
      gender: row.gender,
      isFeatured: Boolean(Number(row.is_featured)),
      isNew: Boolean(Number(row.is_new)),
      imageUrl: row.image_url ?? "/placeholder.svg",
      colorImageUrls: colorImageUrlsByProduct.get(productId) ?? {},
      colorIds: [...new Set(variants.map((variant) => variant.colorId))],
      sizeIds: [...new Set(variants.map((variant) => variant.sizeId))],
      variants,
      sizeGuide: parseSizeGuide(row.size_guide),
      colorOptions: [...new Map(productVariantRows.map((v) => [Number(v.color_id), { id: Number(v.color_id), name: String(v.color_name), hexCode: String(v.hex_code) }])).values()],
      sizeOptions: [...new Map(productVariantRows.map((v) => [Number(v.size_id), { id: Number(v.size_id), name: String(v.size_name), sortOrder: Number(v.sort_order) }])).values()],
      rating: Number(row.review_rating ?? 0),
      reviewCount: Number(row.review_count ?? 0),
    };
  });
}

async function readStoreCatalog(): Promise<{ categories: Category[]; colors: Color[]; sizes: Size[] }> {
  try {
    const [[categoryRows], [colorRows], [sizeRows]] = await Promise.all([
      pool.query<RowDataPacket[]>("SELECT id, name, slug, description, image_url FROM categories ORDER BY sort_order, name"),
      pool.query<RowDataPacket[]>("SELECT id, name, hex_code FROM colors ORDER BY name"),
      pool.query<RowDataPacket[]>("SELECT id, name, sort_order FROM sizes ORDER BY sort_order, name"),
    ]);
    return {
      categories: categoryRows.map((row) => ({ id: Number(row.id), name: String(row.name), slug: String(row.slug), description: String(row.description ?? ""), imageUrl: String(row.image_url ?? "/placeholder.svg") })),
      colors: colorRows.map((row) => ({ id: Number(row.id), name: String(row.name), hexCode: String(row.hex_code) })),
      sizes: sizeRows.map((row) => ({ id: Number(row.id), name: String(row.name), sortOrder: Number(row.sort_order) })),
    };
  } catch (error) {
    console.error("Store catalog query error:", error);
    return { categories, colors, sizes };
  }
}

const getCachedStoreCatalog = unstable_cache(readStoreCatalog, ["store-catalog-v1"], {
  revalidate: 300,
  tags: ["store-catalog"],
});

export async function getStoreCatalog() {
  return getCachedStoreCatalog();
}

export async function getStoreCategoryById(id: number) {
  const catalog = await getStoreCatalog();
  return catalog.categories.find((category) => category.id === id);
}

type ProductRow = RowDataPacket & {
  id: string | number;
  category_id: number;
  product_type: string;
  name: string;
  slug: string;
  description: string | null;
  size_guide: unknown;
  material: string | null;
  care_instructions: string | null;
  base_price: number;
  sale_price: number | null;
  gender: Product["gender"];
  is_featured: number | boolean;
  is_new: number | boolean;
  image_url: string | null;
  review_rating: number | null;
  review_count: number;
};

async function readStoreProducts(): Promise<Product[]> {
  try {
    const [rows] = await pool.query<ProductRow[]>(
      `${PRODUCT_SELECT} WHERE p.status = 'active' ORDER BY p.created_at DESC`,
    );
    if (rows.length === 0) return [];

    const ids = rows.map((row) => String(row.id));
    const placeholders = ids.map(() => "?").join(", ");
    const [variantRows] = await pool.query<RowDataPacket[]>(
      `${VARIANT_SELECT} WHERE pv.product_id IN (${placeholders}) ORDER BY pv.id`,
      ids,
    );
    return mapStoreProductRows(rows, variantRows);
  } catch (error) {
    console.error("Store products query error:", error);
    return sampleProducts;
  }
}

const getCachedStoreProducts = unstable_cache(readStoreProducts, ["store-products-v1"], {
  revalidate: 30,
  tags: ["store-products"],
});

export async function getStoreProducts(): Promise<Product[]> {
  return getCachedStoreProducts();
}

export type StoreProductPage = {
  products: Product[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  unavailable?: boolean;
};

async function readStoreProductsPage(
  filters: ProductFilters,
  requestedPage: number,
  requestedPageSize: number,
): Promise<StoreProductPage> {
  const pageSize = Math.max(1, Math.min(48, Math.trunc(requestedPageSize) || 12));
  try {
    const where = ["p.status = 'active'"];
    const values: Array<string | number> = [];

    if (filters.category) {
      where.push("EXISTS (SELECT 1 FROM categories fc WHERE fc.id = p.category_id AND fc.slug = ?)");
      values.push(filters.category.slice(0, 120));
    }
    if (filters.type && Object.prototype.hasOwnProperty.call(PRODUCT_TYPES, filters.type)) {
      where.push("p.product_type = ?");
      values.push(filters.type);
    }
    if (filters.couponCode && /^[A-Z0-9_-]{3,30}$/.test(filters.couponCode)) {
      where.push(`EXISTS (
        SELECT 1 FROM coupons campaign_coupon
        WHERE campaign_coupon.code = ? AND campaign_coupon.is_active = 1
          AND (campaign_coupon.starts_at IS NULL OR campaign_coupon.starts_at <= NOW())
          AND (campaign_coupon.ends_at IS NULL OR campaign_coupon.ends_at >= NOW())
          AND (campaign_coupon.usage_limit IS NULL OR campaign_coupon.used_count < campaign_coupon.usage_limit)
          AND (campaign_coupon.product_type IS NULL OR FIND_IN_SET(p.product_type, campaign_coupon.product_type) > 0)
      )`);
      values.push(filters.couponCode);
    }
    const query = filters.q?.trim().slice(0, 100);
    if (query) {
      where.push("p.name LIKE ?");
      values.push(`%${query}%`);
    }
    if (filters.maxPrice && Number.isFinite(filters.maxPrice) && filters.maxPrice > 0) {
      where.push("COALESCE(p.sale_price, p.base_price) <= ?");
      values.push(Math.trunc(filters.maxPrice));
    }

    const sizeNames = [...new Set((filters.sizes ?? []).filter((value) => value.length <= 20))].slice(0, 10);
    if (sizeNames.length) {
      where.push(`EXISTS (
        SELECT 1 FROM product_variants fsv JOIN sizes fs ON fs.id = fsv.size_id
        WHERE fsv.product_id = p.id AND fs.name IN (${sizeNames.map(() => "?").join(", ")})
      )`);
      values.push(...sizeNames);
    }
    const colorNames = [...new Set((filters.colors ?? []).filter((value) => value.length <= 50))].slice(0, 10);
    if (colorNames.length) {
      where.push(`EXISTS (
        SELECT 1 FROM product_variants fcv JOIN colors fc ON fc.id = fcv.color_id
        WHERE fcv.product_id = p.id AND fc.name IN (${colorNames.map(() => "?").join(", ")})
      )`);
      values.push(...colorNames);
    }

    const clause = where.join(" AND ");
    const [countRows] = await pool.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM products p WHERE ${clause}`,
      values,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, Math.trunc(requestedPage) || 1), totalPages);
    const sort = filters.sort === "price-asc"
      ? "COALESCE(p.sale_price, p.base_price) ASC, p.created_at DESC"
      : filters.sort === "price-desc"
        ? "COALESCE(p.sale_price, p.base_price) DESC, p.created_at DESC"
        : "p.created_at DESC";
    const offset = (page - 1) * pageSize;
    const [rows] = await pool.execute<ProductRow[]>(
      // TiDB rejects bound parameters for LIMIT/OFFSET. Both values are
      // integers derived from the validated page and pageSize above.
      `${PRODUCT_SELECT} WHERE ${clause} ORDER BY ${sort} LIMIT ${pageSize} OFFSET ${offset}`,
      values,
    );
    if (!rows.length) return { products: [], total, page, pageSize, totalPages };

    const ids = rows.map((row) => String(row.id));
    const placeholders = ids.map(() => "?").join(", ");
    const [variantRows] = await pool.query<RowDataPacket[]>(
      `${VARIANT_SELECT} WHERE pv.product_id IN (${placeholders}) ORDER BY pv.id`,
      ids,
    );
    return { products: mapStoreProductRows(rows, variantRows), total, page, pageSize, totalPages };
  } catch (error) {
    console.error("Store product page query error:", error);
    // Sample products are for local development only. Returning them in
    // production hides database connection/configuration failures as if the
    // live catalog contained these sample rows.
    if (process.env.NODE_ENV === "production") {
      const page = Math.max(1, Math.trunc(requestedPage) || 1);
      return { products: [], total: 0, page, pageSize, totalPages: 1, unavailable: true };
    }

    if (filters.couponCode) {
      const page = Math.max(1, Math.trunc(requestedPage) || 1);
      return { products: [], total: 0, page, pageSize, totalPages: 1, unavailable: true };
    }

    const fallbackProducts = filterStoreProducts(sampleProducts, filters);
    const total = fallbackProducts.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, Math.trunc(requestedPage) || 1), totalPages);
    const start = (page - 1) * pageSize;
    return { products: fallbackProducts.slice(start, start + pageSize), total, page, pageSize, totalPages };
  }
}

const getCachedStoreProductsPage = unstable_cache(readStoreProductsPage, ["store-product-page-v1"], {
  revalidate: 30,
  tags: ["store-products"],
});

export async function getStoreProductsPage(
  filters: ProductFilters,
  page: number,
  pageSize = 12,
): Promise<StoreProductPage> {
  // Don't create shared cache entries from arbitrary text searches.
  if (filters.q?.trim()) return readStoreProductsPage(filters, page, pageSize);
  return getCachedStoreProductsPage(filters, page, pageSize);
}

async function readHomeStoreProducts(): Promise<Product[]> {
  try {
    const [[featuredRows], [newRows]] = await Promise.all([
      pool.execute<ProductRow[]>(`${PRODUCT_SELECT} WHERE p.status = 'active' AND p.is_featured = 1 ORDER BY p.created_at DESC LIMIT 4`),
      pool.execute<ProductRow[]>(`${PRODUCT_SELECT} WHERE p.status = 'active' AND p.is_new = 1 ORDER BY p.created_at DESC LIMIT 4`),
    ]);
    const rows = [...new Map([...featuredRows, ...newRows].map((row) => [String(row.id), row])).values()];
    if (!rows.length) return [];
    const ids = rows.map((row) => String(row.id));
    const placeholders = ids.map(() => "?").join(", ");
    const [variantRows] = await pool.query<RowDataPacket[]>(
      `${VARIANT_SELECT} WHERE pv.product_id IN (${placeholders}) ORDER BY pv.id`,
      ids,
    );
    return mapStoreProductRows(rows, variantRows);
  } catch (error) {
    console.error("Home products query error:", error);
    return sampleProducts;
  }
}

const getCachedHomeStoreProducts = unstable_cache(readHomeStoreProducts, ["home-store-products-v1"], {
  revalidate: 30,
  tags: ["store-products"],
});

export async function getHomeStoreProducts(): Promise<Product[]> {
  return getCachedHomeStoreProducts();
}

async function readStoreProductBySlug(slug: string) {
  try {
    const [rows] = await pool.execute<ProductRow[]>(
      `${PRODUCT_SELECT} WHERE p.slug = ? AND p.status = 'active' LIMIT 1`,
      [slug],
    );
    if (!rows.length) return undefined;
    const [[variantRows], [colorImageRows]] = await Promise.all([
      pool.execute<RowDataPacket[]>(
        `${VARIANT_SELECT} WHERE pv.product_id = ? ORDER BY pv.id`,
        [rows[0].id],
      ),
      pool.execute<RowDataPacket[]>(
        `SELECT product_id, color_id, url FROM product_images
         WHERE product_id = ? AND color_id IS NOT NULL
         ORDER BY sort_order, id`,
        [rows[0].id],
      ),
    ]);
    return mapStoreProductRows(rows, variantRows, colorImageRows)[0];
  } catch (error) {
    console.error("Store product detail query error:", error);
    return sampleProducts.find((product) => product.slug === slug);
  }
}

const getCachedStoreProductBySlug = unstable_cache(readStoreProductBySlug, ["store-product-by-slug-v1"], {
  revalidate: 30,
  tags: ["store-products"],
});

export async function getStoreProductBySlug(slug: string) {
  return getCachedStoreProductBySlug(slug);
}

async function readRelatedStoreProducts(categoryId: number, excludedProductId: string, limit = 4) {
  try {
    // TiDB can reject a bound placeholder in LIMIT for prepared statements
    // (ER_WRONG_ARGUMENTS). Keep the limit numeric and clamped before embedding it.
    const safeLimit = Math.max(1, Math.min(8, Math.trunc(limit) || 4));
    const [rows] = await pool.query<ProductRow[]>(
      `${PRODUCT_SELECT} WHERE p.category_id = ? AND p.id <> ? AND p.status = 'active'
       ORDER BY p.created_at DESC LIMIT ${safeLimit}`,
      [categoryId, excludedProductId],
    );
    if (!rows.length) return [];
    const ids = rows.map((row) => String(row.id));
    const placeholders = ids.map(() => "?").join(", ");
    const [variantRows] = await pool.query<RowDataPacket[]>(
      `${VARIANT_SELECT} WHERE pv.product_id IN (${placeholders}) ORDER BY pv.id`,
      ids,
    );
    return mapStoreProductRows(rows, variantRows);
  } catch (error) {
    console.error("Related store products query error:", error);
    return sampleProducts.filter((product) => product.categoryId === categoryId && product.id !== excludedProductId).slice(0, limit);
  }
}

const getCachedRelatedStoreProducts = unstable_cache(readRelatedStoreProducts, ["related-store-products-v1"], {
  revalidate: 30,
  tags: ["store-products"],
});

export async function getRelatedStoreProducts(categoryId: number, excludedProductId: string, limit = 4) {
  return getCachedRelatedStoreProducts(categoryId, excludedProductId, limit);
}

export function filterStoreProducts(products: Product[], filters: ProductFilters, catalog: { categories?: typeof categories; colors?: typeof colors; sizes?: typeof sizes } = {}) {
  const categoryRows = catalog.categories ?? categories;
  const colorRows = catalog.colors ?? colors;
  const sizeRows = catalog.sizes ?? sizes;
  const category = categoryRows.find((item) => item.slug === filters.category);
  const query = filters.q?.trim().toLocaleLowerCase("vi");
  const result = products.filter((product) => {
    if (category && product.categoryId !== category.id) return false;
    if (filters.type && product.productType !== filters.type) return false;
    if (query && !product.name.toLocaleLowerCase("vi").includes(query)) return false;
    if (filters.maxPrice && (product.salePrice ?? product.basePrice) > filters.maxPrice) return false;
    if (filters.sizes?.length) {
      const availableSizes = product.sizeIds.map((id) => sizeRows.find((item) => item.id === id)?.name ?? getSize(id)?.name);
      if (!filters.sizes.some((size) => availableSizes.includes(size))) return false;
    }
    if (filters.colors?.length) {
      const availableColors = product.colorIds.map((id) => colorRows.find((item) => item.id === id)?.name ?? getColor(id)?.name);
      if (!filters.colors.some((color) => availableColors.includes(color))) return false;
    }
    return true;
  });

  if (filters.sort === "price-asc") result.sort((a, b) => (a.salePrice ?? a.basePrice) - (b.salePrice ?? b.basePrice));
  if (filters.sort === "price-desc") result.sort((a, b) => (b.salePrice ?? b.basePrice) - (a.salePrice ?? a.basePrice));
  if (filters.sort === "newest") result.sort((a, b) => Number(b.isNew) - Number(a.isNew));
  return result;
}
