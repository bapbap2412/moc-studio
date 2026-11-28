import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { getSession } from "@/lib/session";
import { isSameOriginRequest } from "@/lib/request-security";

export const runtime = "nodejs";

type CartRow = RowDataPacket & {
  variant_id: string;
  quantity: number;
  product_slug: string;
  product_name: string;
  image_url: string | null;
  color_name: string | null;
  size_name: string | null;
  unit_price: number;
  stock_quantity: number;
};

async function readCart(userId: string) {
  const [rows] = await pool.execute<CartRow[]>(
    `SELECT ci.variant_id, ci.quantity, p.slug AS product_slug, p.name AS product_name,
       (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order, pi.id LIMIT 1) AS image_url,
       c.name AS color_name, s.name AS size_name,
       COALESCE(pv.price_override, p.sale_price, p.base_price) AS unit_price,
       pv.stock_quantity
     FROM carts cart
     JOIN cart_items ci ON ci.cart_id = cart.id
     JOIN product_variants pv ON pv.id = ci.variant_id
     JOIN products p ON p.id = pv.product_id AND p.status = 'active'
     LEFT JOIN colors c ON c.id = pv.color_id
     LEFT JOIN sizes s ON s.id = pv.size_id
     WHERE cart.user_id = ? AND pv.stock_quantity > 0
     ORDER BY ci.id`,
    [userId],
  );
  return rows.map((row) => ({
    variantId: String(row.variant_id),
    productSlug: String(row.product_slug),
    name: String(row.product_name),
    imageUrl: String(row.image_url ?? "/placeholder.svg"),
    colorName: String(row.color_name ?? "—"),
    sizeName: String(row.size_name ?? "—"),
    unitPrice: Number(row.unit_price),
    quantity: Math.min(Number(row.quantity), Number(row.stock_quantity), 20),
    maxQuantity: Math.min(Number(row.stock_quantity), 20),
  }));
}

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "customer") {
    return NextResponse.json({ authenticated: false, items: [] });
  }
  try {
    return NextResponse.json({ authenticated: true, items: await readCart(session.userId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Read cart error:", error);
    return NextResponse.json({ message: "Không thể tải giỏ hàng." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ message: "Yêu cầu không hợp lệ." }, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== "customer") return NextResponse.json({ message: "Vui lòng đăng nhập." }, { status: 401 });

  try {
    const body = await request.json() as { items?: unknown; merge?: unknown };
    if (!Array.isArray(body.items) || body.items.length > 30) {
      return NextResponse.json({ message: "Giỏ hàng không hợp lệ." }, { status: 400 });
    }
    const incoming = new Map<string, number>();
    for (const item of body.items) {
      if (!item || typeof item !== "object") return NextResponse.json({ message: "Giỏ hàng không hợp lệ." }, { status: 400 });
      const row = item as Record<string, unknown>;
      const variantId = typeof row.variantId === "string" ? row.variantId : "";
      const quantity = Number(row.quantity);
      if (!/^[0-9a-f-]{36}$/i.test(variantId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        return NextResponse.json({ message: "Thông tin sản phẩm trong giỏ không hợp lệ." }, { status: 400 });
      }
      incoming.set(variantId, Math.min(20, (incoming.get(variantId) ?? 0) + quantity));
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [cartRows] = await conn.execute<RowDataPacket[]>("SELECT id FROM carts WHERE user_id = ? FOR UPDATE", [session.userId]);
      let cartId = cartRows.length ? String(cartRows[0].id) : "";
      if (!cartId) {
        cartId = randomUUID();
        await conn.execute("INSERT INTO carts (id, user_id) VALUES (?, ?)", [cartId, session.userId]);
      }

      if (body.merge === true) {
        const [existing] = await conn.execute<RowDataPacket[]>("SELECT variant_id, quantity FROM cart_items WHERE cart_id = ?", [cartId]);
        for (const row of existing) {
          const id = String(row.variant_id);
          // Local storage usually mirrors this saved cart. Taking the larger
          // copy makes repeated syncs idempotent instead of doubling quantities.
          incoming.set(id, Math.min(20, Math.max(incoming.get(id) ?? 0, Number(row.quantity))));
        }
      }

      await conn.execute("DELETE FROM cart_items WHERE cart_id = ?", [cartId]);
      for (const [variantId, quantity] of incoming) {
        const [variants] = await conn.execute<RowDataPacket[]>(
          `SELECT pv.id, pv.stock_quantity FROM product_variants pv
           JOIN products p ON p.id = pv.product_id
           WHERE pv.id = ? AND pv.stock_quantity > 0 AND p.status = 'active' LIMIT 1`,
          [variantId],
        );
        if (!variants.length) continue;
        await conn.execute("INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES (?, ?, ?)", [cartId, variantId, Math.min(quantity, Number(variants[0].stock_quantity))]);
      }
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
    return NextResponse.json({ authenticated: true, items: await readCart(session.userId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Save cart error:", error);
    return NextResponse.json({ message: "Không thể lưu giỏ hàng." }, { status: 500 });
  }
}
