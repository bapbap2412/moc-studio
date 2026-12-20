import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE, formatPrice } from '@/lib/format'

export function getShippingFee(subtotal: number, shippingFee = SHIPPING_FEE, freeShippingThreshold = FREE_SHIPPING_THRESHOLD) {
  return subtotal >= freeShippingThreshold || subtotal === 0 ? 0 : shippingFee
}

export function OrderSummary({ subtotal, discount = 0, children, shippingFee = SHIPPING_FEE, freeShippingThreshold = FREE_SHIPPING_THRESHOLD }: {
  subtotal: number; discount?: number; children?: React.ReactNode; shippingFee?: number; freeShippingThreshold?: number;
}) {
  const shipping = getShippingFee(subtotal, shippingFee, freeShippingThreshold)
  const remaining = freeShippingThreshold - subtotal

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)] sm:p-6">
      <div><p className="text-xs font-medium uppercase tracking-[.16em] text-muted-foreground">Thanh toán</p><h2 className="mt-1 font-serif text-2xl">Tóm tắt đơn hàng</h2></div>
      {remaining > 0 && subtotal > 0 && (
        <div>
          <p className="text-xs text-muted-foreground">
            Mua thêm <span className="font-medium text-foreground">{formatPrice(remaining)}</span> để được miễn phí giao hàng
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, (subtotal / freeShippingThreshold) * 100)}%` }} />
          </div>
        </div>
      )}
      <dl className="flex flex-col gap-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Tạm tính</dt>
          <dd>{formatPrice(subtotal)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Phí vận chuyển</dt>
          <dd>{shipping === 0 ? 'Miễn phí' : formatPrice(shipping)}</dd>
        </div>
        {discount > 0 && (
          <div className="flex justify-between text-accent">
            <dt>Giảm giá</dt>
            <dd>-{formatPrice(discount)}</dd>
          </div>
        )}
        <div className="flex justify-between border-t border-border pt-4 text-base font-semibold">
          <dt>Tổng cộng</dt>
          <dd>{formatPrice(subtotal + shipping - discount)}</dd>
        </div>
      </dl>
      {children}
    </div>
  )
}
