'use client'

import Image from 'next/image'
import { useState } from 'react'
import { ProductPurchase } from '@/components/product/product-purchase'
import type { Product } from '@/lib/data'

export function ProductDetails({
  product,
  categoryImageUrl,
  shippingFee,
  freeShippingThreshold,
  returnDays,
}: {
  product: Product
  categoryImageUrl?: string
  shippingFee: number
  freeShippingThreshold: number
  returnDays: number
}) {
  const [colorId, setColorId] = useState<number | null>(product.colorIds[0] ?? null)
  const imageUrl = (colorId && product.colorImageUrls[colorId]) || product.imageUrl
  const categoryImage = categoryImageUrl ?? imageUrl
  const selectedColorName = product.colorOptions.find((color) => color.id === colorId)?.name

  return (
    <div className="mt-6 grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
      <div className="grid grid-cols-2 gap-3">
        <div className="relative col-span-2 aspect-[3/4] overflow-hidden bg-muted">
          <Image
            src={imageUrl}
            alt={selectedColorName ? `${product.name} - ${selectedColorName}` : product.name}
            fill
            unoptimized={/^https?:\/\//i.test(imageUrl)}
            priority
            sizes="(min-width: 1024px) 55vw, 100vw"
            className="object-cover"
          />
        </div>
        <div className="relative aspect-square overflow-hidden bg-muted">
          <Image
            src={imageUrl}
            alt=""
            fill
            unoptimized={/^https?:\/\//i.test(imageUrl)}
            sizes="(min-width: 1024px) 27vw, 50vw"
            className="scale-150 object-cover object-top"
          />
        </div>
        <div className="relative aspect-square overflow-hidden bg-muted">
          <Image
            src={categoryImage}
            alt=""
            fill
            unoptimized={/^https?:\/\//i.test(categoryImage)}
            sizes="(min-width: 1024px) 27vw, 50vw"
            className="object-cover"
          />
        </div>
      </div>

      <div className="lg:sticky lg:top-32 lg:self-start">
        <ProductPurchase
          product={product}
          shippingFee={shippingFee}
          freeShippingThreshold={freeShippingThreshold}
          returnDays={returnDays}
          colorId={colorId}
          onColorChange={setColorId}
        />
      </div>
    </div>
  )
}
