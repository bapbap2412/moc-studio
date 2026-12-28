import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { ProductCard } from '@/components/product-card'
import { products } from '@/lib/data'
import { sectionLinkClass } from '@/components/home/section-link'

export const metadata: Metadata = {
  title: 'Chương trình khuyến mãi',
  description: 'Khám phá những sản phẩm MỘC Studio đang được ưu đãi.',
}

const saleProducts = products.filter(
  (product) => product.salePrice !== null && product.salePrice > 0 && product.salePrice < product.basePrice,
)

export default function PromotionsPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 md:px-8 md:py-12">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Trang chủ</Link>
        <span className="mx-2" aria-hidden="true">/</span>
        <span className="text-foreground">Chương trình khuyến mãi</span>
      </nav>
      <div className="mt-5 flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-[.18em] text-muted-foreground">MỘC Studio <span className="mx-1.5">/</span> Ưu đãi</p>
          <h1 className="mt-2 font-serif text-4xl md:text-5xl">Sản phẩm đang giảm giá</h1>
          <p className="mt-2 text-sm text-muted-foreground">{saleProducts.length} sản phẩm</p>
        </div>
        <Link href="/san-pham" className={sectionLinkClass}>
          Xem tất cả sản phẩm
          <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>
      {saleProducts.length ? (
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-5 md:gap-y-12">
          {saleProducts.map((product, index) => <ProductCard key={product.id} product={product} priority={index < 2} />)}
        </div>
      ) : (
        <p className="mt-8 rounded-2xl border border-border bg-card py-16 text-center text-sm text-muted-foreground">Hiện chưa có sản phẩm giảm giá.</p>
      )}
    </main>
  )
}
