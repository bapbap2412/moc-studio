import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { ProductCard } from '@/components/product-card'
import { ShopFilters } from '@/components/shop/shop-filters'
import { SortSelect } from '@/components/shop/sort-select'
import { PRODUCT_TYPES, type ProductFilters, type ProductType } from '@/lib/data'
import { getStoreCatalog, getStoreProductsPage } from '@/lib/store-products'

export const metadata: Metadata = {
  title: 'Sản phẩm',
  description: 'Khám phá toàn bộ sản phẩm thời trang nam, nữ và phụ kiện của MỘC Studio.',
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

function pageHref(searchParams: Record<string, string | string[] | undefined>, page: number) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === 'page' || value === undefined) continue
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, item)
  }
  if (page > 1) params.set('page', String(page))
  const query = params.toString()
  return query ? `/san-pham?${query}` : '/san-pham'
}

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const sort = param(sp.sort)
  const type = param(sp.type)
  const rawCouponCode = param(sp.coupon)?.trim().toUpperCase() ?? ''
  const couponCode = /^[A-Z0-9_-]{3,30}$/.test(rawCouponCode) ? rawCouponCode : undefined
  const maxPrice = Number(param(sp.maxPrice))
  const requestedPage = Number(param(sp.page))

  const filters: ProductFilters = {
    category: param(sp.category),
    type: type && Object.prototype.hasOwnProperty.call(PRODUCT_TYPES, type) ? type as ProductType : undefined,
    couponCode,
    q: param(sp.q),
    sizes: param(sp.sizes)?.split(',').filter((value) => value.length <= 20).slice(0, 10),
    colors: param(sp.colors)?.split(',').filter((value) => value.length <= 50).slice(0, 10),
    maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : undefined,
    sort: sort === 'price-asc' || sort === 'price-desc' || sort === 'newest' ? sort : undefined,
  }

  const [productPage, catalog] = await Promise.all([
    getStoreProductsPage(filters, requestedPage, 12),
    getStoreCatalog(),
  ])
  const results = productPage.products
  const category = catalog.categories.find((c) => c.slug === filters.category)
  const title = filters.couponCode ? `Sản phẩm áp dụng mã ${filters.couponCode}` : filters.q ? `Kết quả cho “${filters.q}”` : (category?.name ?? 'Tất cả sản phẩm')

  return (
    <main className="mx-0 w-full min-w-0 max-w-7xl px-4 py-8 md:mx-auto md:px-8 md:py-12">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <ol className="flex gap-2"><li><Link href="/" className="transition hover:text-foreground">Trang chủ</Link></li><li aria-hidden="true">/</li><li className="text-foreground">{filters.couponCode ? 'Ưu đãi mùa đông' : category?.name ?? (filters.q ? 'Tìm kiếm' : 'Sản phẩm')}</li></ol>
      </nav>
      <div className="mt-5 flex flex-col gap-4 border-b border-border pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[.18em] text-muted-foreground">MỘC Studio <span className="mx-1.5">/</span> {filters.couponCode ? 'Winter edit' : 'Bộ sưu tập'}</p>
          <h1 className="mt-2 font-serif text-4xl md:text-5xl">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{productPage.total} sản phẩm</p>
        </div>
        <SortSelect />
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-12">
        <ShopFilters categories={catalog.categories} colors={catalog.colors} sizes={catalog.sizes} />
        <div className="flex-1">
          {results.length > 0 ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-5 md:gap-y-12">
              {results.map((p, i) => (
                <ProductCard key={p.id} product={p} priority={i < 3} />
              ))}
            </div>
          ) : productPage.unavailable ? (
            <div role="status" className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card py-20 text-center">
              <p className="font-serif text-2xl">Chưa tải được danh sách sản phẩm</p>
              <p className="text-sm text-muted-foreground">Vui lòng thử lại sau. Nếu lỗi tiếp tục xảy ra, hãy liên hệ cửa hàng.</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card py-20 text-center">
              <p className="font-serif text-2xl">{filters.couponCode ? `Chưa có sản phẩm áp dụng mã ${filters.couponCode}` : 'Không tìm thấy sản phẩm'}</p>
              <p className="text-sm text-muted-foreground">{filters.couponCode ? 'Mã có thể đã hết hạn, hết lượt hoặc chưa được áp dụng cho loại sản phẩm nào.' : 'Hãy thử bỏ bớt bộ lọc hoặc tìm với từ khóa khác.'}</p>
            </div>
          )}
          {productPage.totalPages > 1 && (
            <nav aria-label="Phân trang sản phẩm" className="mt-12 flex items-center justify-center gap-3">
              {productPage.page > 1 ? (
                <Link href={pageHref(sp, productPage.page - 1)} aria-label="Trang trước" className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium transition hover:border-primary/40 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
                  <ArrowLeft size={15} aria-hidden="true" />Trước
                </Link>
              ) : <span className="inline-flex h-10 items-center gap-2 rounded-full border border-border/70 bg-card/60 px-4 text-sm text-muted-foreground"><ArrowLeft size={15} aria-hidden="true" />Trước</span>}
              <span aria-live="polite" className="rounded-full bg-secondary/70 px-4 py-2 text-xs font-medium tracking-wide text-muted-foreground">Trang {productPage.page} / {productPage.totalPages}</span>
              {productPage.page < productPage.totalPages ? (
                <Link href={pageHref(sp, productPage.page + 1)} aria-label="Trang sau" className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium transition hover:border-primary/40 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
                  Sau<ArrowRight size={15} aria-hidden="true" />
                </Link>
              ) : <span className="inline-flex h-10 items-center gap-2 rounded-full border border-border/70 bg-card/60 px-4 text-sm text-muted-foreground">Sau<ArrowRight size={15} aria-hidden="true" /></span>}
            </nav>
          )}
        </div>
      </div>
    </main>
  )
}
