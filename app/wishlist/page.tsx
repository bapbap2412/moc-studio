import Link from "next/link";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2/promise";
import { ProductCard } from "@/components/product-card";
import { getSession } from "@/lib/session";
import pool from "@/lib/db";
import { getStoreProducts } from "@/lib/store-products";

export const metadata = { title: "Sản phẩm yêu thích" };

export default async function WishlistPage() {
  const session = await getSession();
  if (!session || session.role !== "customer") redirect("/dang-nhap?returnTo=%2Fwishlist");

  const [rows] = await pool.execute<RowDataPacket[]>("SELECT product_id FROM wishlists WHERE user_id = ?", [session.userId]);
  const ids = new Set(rows.map((row) => String(row.product_id)));
  const products = (await getStoreProducts()).filter((product) => ids.has(product.id));

  return (
    <main className="mx-auto min-h-[60vh] max-w-7xl px-4 py-8 md:px-8 md:py-12">
      <p className="text-xs font-medium uppercase tracking-[.18em] text-muted-foreground">MỘC Studio <span className="mx-1.5">/</span> Tài khoản</p>
      <div className="mt-5 border-b border-border pb-6"><h1 className="font-serif text-4xl md:text-5xl">Sản phẩm yêu thích</h1><p className="mt-2 text-sm text-muted-foreground">{products.length} sản phẩm</p></div>
      {products.length ? <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-5 md:gap-y-12">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div> : (
        <div className="mt-8 rounded-2xl border border-border bg-card py-16 text-center">
          <p className="text-sm text-muted-foreground">Danh sách yêu thích đang trống.</p>
          <Link href="/san-pham" className="mt-4 inline-flex items-center rounded-full bg-primary px-5 py-2.5 text-sm text-primary-foreground">Khám phá sản phẩm</Link>
        </div>
      )}
    </main>
  );
}
