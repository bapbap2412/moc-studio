'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { useCart } from '@/components/cart-provider'
import { OrderSummary } from '@/components/cart/order-summary'
import { formatPrice } from '@/lib/format'

export function CartView({ shippingFee, freeShippingThreshold }: { shippingFee: number; freeShippingThreshold: number }) {
  const { items, subtotal, updateQuantity, removeItem } = useCart()

  if (items.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-border bg-card px-5 py-20 text-center shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)]">
        <span className="mb-1 flex h-16 w-16 items-center justify-center rounded-full bg-secondary text-primary"><ShoppingBag className="h-7 w-7" aria-hidden="true" /></span>
        <p className="font-serif text-2xl">Giỏ hàng của bạn đang trống</p>
        <p className="max-w-md text-sm text-muted-foreground">Khám phá bộ sưu tập mới và chọn cho mình món đồ yêu thích.</p>
        <Link
          href="/san-pham"
          className="mt-2 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-7 text-sm font-medium text-primary-foreground transition hover:opacity-90"
        >
          Tiếp tục mua sắm <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    )
  }

  return (
    <div className="mt-7 grid items-start gap-5 lg:grid-cols-[1fr_370px]">
      <section className="rounded-2xl border border-border bg-card p-4 shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)] sm:p-6" aria-label="Sản phẩm trong giỏ hàng">
      <div className="mb-2 flex items-center justify-between gap-4"><h2 className="font-serif text-xl">Sản phẩm đã chọn</h2><span className="text-xs text-muted-foreground">{items.reduce((count, item) => count + item.quantity, 0)} sản phẩm</span></div>
      <ul className="divide-y divide-border">
        {items.map((item) => (
          <li key={item.variantId} className="flex gap-3 py-5 sm:gap-5">
            <Link href={`/san-pham/${item.productSlug}`} className="relative aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-xl bg-muted sm:w-28">
              <Image src={item.imageUrl} alt={item.name} fill unoptimized={/^https?:\/\//i.test(item.imageUrl)} sizes="112px" className="object-cover" />
            </Link>
            <div className="flex flex-1 flex-col justify-between gap-3">
              <div className="flex justify-between gap-4">
                <div>
                  <Link href={`/san-pham/${item.productSlug}`} className="text-sm font-medium hover:underline">
                    {item.name}
                  </Link>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.colorName} / {item.sizeName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.variantId)}
                  aria-label={`Xóa ${item.name} khỏi giỏ`}
                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="flex items-end justify-between gap-4">
                <div className="flex h-9 items-center rounded-full border border-border">
                  <button
                    type="button"
                    aria-label="Giảm số lượng"
                    onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                    className="flex size-9 items-center justify-center rounded-full transition hover:bg-secondary"
                  >
                    <Minus className="size-3.5" />
                  </button>
                  <span className="w-7 text-center text-sm">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label="Tăng số lượng"
                    onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                    className="flex size-9 items-center justify-center rounded-full transition hover:bg-secondary"
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>
                <p className="text-sm font-medium">{formatPrice(item.unitPrice * item.quantity)}</p>
              </div>
            </div>
          </li>
        ))}
      </ul>
      </section>

      <div className="lg:sticky lg:top-32 lg:self-start">
        <OrderSummary subtotal={subtotal} shippingFee={shippingFee} freeShippingThreshold={freeShippingThreshold}>
          <Link
            href="/thanh-toan"
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            Tiến hành thanh toán <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link href="/san-pham" className="text-center text-sm underline underline-offset-4">
            Tiếp tục mua sắm
          </Link>
        </OrderSummary>
      </div>
    </div>
  )
}
