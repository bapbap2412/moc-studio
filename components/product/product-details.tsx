'use client'

import Image from 'next/image'
import { useState } from 'react'
import { ProductPurchase } from '@/components/product/product-purchase'
import type { Product } from '@/lib/data'

export function ProductDetails({
  product,
  shippingFee,
  freeShippingThreshold,
  returnDays,
}: {
  product: Product
  shippingFee: number
  freeShippingThreshold: number
  returnDays: number
}) {
  const [colorId, setColorId] = useState<number | null>(product.colorIds[0] ?? null)
  const imageUrl = (colorId && product.colorImageUrls[colorId]) || product.imageUrl
  const selectedColorName = product.colorOptions.find((color) => color.id === colorId)?.name

  return (
    <div className="mt-6 grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
      <div>
        <div className="relative aspect-[3/4] overflow-hidden bg-muted">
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
