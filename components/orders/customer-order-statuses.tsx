import { PAYMENT_STATUSES, ORDER_STATUSES } from '@/lib/admin-types'
import { formatPrice } from '@/lib/format'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { sectionLinkClass } from '@/components/home/section-link'

export type CustomerOrderStatus = {
  id: string
  code: string
  status: string
  payment_status: string
  total: number
  created_at: string
}

export function CustomerOrderStatuses({
  orders,
  title = 'Đơn hàng gần đây',
  showAllLink = true,
}: {
  orders: CustomerOrderStatus[]
  title?: string
  showAllLink?: boolean
}) {
  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)] sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div className="flex w-full items-center justify-between gap-4"><h2 className="font-serif text-xl sm:text-2xl">{title}</h2>{showAllLink && <Link href="/tai-khoan/don-hang" className={`${sectionLinkClass} shrink-0`}>Xem tất cả <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" /></Link>}</div>
      </div>
      {orders.length === 0 ? (
        <p className="rounded-xl border border-border bg-background px-5 py-6 text-sm text-muted-foreground">
          Chưa có đơn hàng để theo dõi. Trạng thái sẽ xuất hiện tại đây sau khi bạn đặt hàng.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border px-4">
          {orders.map((order) => {
            const orderStatus = ORDER_STATUSES[order.status] ?? { label: order.status, badgeClass: 'bg-neutral-100 text-neutral-700' }
            const paymentStatus = PAYMENT_STATUSES[order.payment_status] ?? { label: order.payment_status, badgeClass: 'bg-neutral-100 text-neutral-700' }
            return (
              <li key={order.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">Mã đơn {order.code}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{order.created_at} · {formatPrice(order.total)}</p>
                  <Link href={`/tai-khoan/don-hang/${order.id}`} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Chi tiết đơn hàng <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className={`rounded-full px-3 py-1.5 ${orderStatus.badgeClass}`}>Đơn hàng: {orderStatus.label}</span>
                  <span className={`rounded-full px-3 py-1.5 ${paymentStatus.badgeClass}`}>Thanh toán: {paymentStatus.label}</span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
