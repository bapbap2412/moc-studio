import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ProductCard } from '@/components/product-card'
import { ProductDetails } from '@/components/product/product-details'
import { ReviewsList } from '@/components/product/reviews-list'
import { products as sampleProducts } from '@/lib/data'
import { getRelatedStoreProducts, getStoreCategoryById, getStoreProductBySlug } from '@/lib/store-products'
import { getStoreSettings } from '@/lib/store-settings'

type Params = Promise<{ slug: string }>

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return sampleProducts.map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params
  const product = await getStoreProductBySlug(slug)
  if (!product) return { title: 'Không tìm thấy sản phẩm' }
  return { title: product.name, description: product.description }
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params
  const product = await getStoreProductBySlug(slug)
  if (!product) notFound()

  const [related, settings, category] = await Promise.all([
    getRelatedStoreProducts(product.categoryId, product.id),
    getStoreSettings(),
    getStoreCategoryById(product.categoryId),
  ])

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 md:px-8">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <ol className="flex flex-wrap gap-2">
          <li>
            <Link href="/" className="hover:text-foreground">
              Trang chủ
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          {category && (
            <>
              <li>
                <Link href={`/san-pham?category=${category.slug}`} className="hover:text-foreground">
                  {category.name}
                </Link>
              </li>
              <li aria-hidden="true">/</li>
            </>
          )}
          <li className="text-foreground" aria-current="page">
            {product.name}
          </li>
        </ol>
      </nav>

      <ProductDetails
        product={product}
        categoryImageUrl={category?.imageUrl}
        shippingFee={settings.shippingFee}
        freeShippingThreshold={settings.freeShippingThreshold}
        returnDays={settings.returnDays}
      />

      <ReviewsList productId={product.id} slug={product.slug} />

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="pt-24">
          <h2 id="related-heading" className="font-serif text-3xl">
            Có thể bạn cũng thích
          </h2>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
