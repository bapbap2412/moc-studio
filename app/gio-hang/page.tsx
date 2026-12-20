import type { Metadata } from 'next'
import type { RowDataPacket } from 'mysql2/promise'
import { CartView } from '@/components/cart/cart-view'
import { CustomerOrderStatuses, type CustomerOrderStatus } from '@/components/orders/customer-order-statuses'
import { getSession } from '@/lib/session'
import pool from '@/lib/db'
import { getStoreSettings } from '@/lib/store-settings'
import { ShoppingBag } from 'lucide-react'

export const metadata: Metadata = { title: 'Giỏ hàng' }

export default async function CartPage() {
  const session = await getSession()
  const settings = await getStoreSettings()
  let recentOrders: CustomerOrderStatus[] = []

  if (session?.role === 'customer') {
    try {
      const [rows] = await pool.execute<RowDataPacket[]>(
        `SELECT id, code, status, payment_status, total,
          DATE_FORMAT(created_at, '%d/%m/%Y %H:%i') AS created_at
         FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`,
        [session.userId],
      )
      recentOrders = rows.map((row) => ({
        id: String(row.id),
        code: String(row.code),
        status: String(row.status),
        payment_status: String(row.payment_status),
        total: Number(row.total),
        created_at: String(row.created_at),
      }))
    } catch (error) {
      console.error('Cart order statuses error:', error)
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-12">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-medium uppercase tracking-[.18em] text-muted-foreground">MỘC Studio <span className="mx-1.5">/</span> Mua sắm</p><h1 className="mt-2 font-serif text-4xl md:text-5xl">Giỏ hàng</h1><p className="mt-2 text-sm text-muted-foreground">Kiểm tra sản phẩm trước khi hoàn tất đơn hàng.</p></div><div className="hidden h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary sm:flex"><ShoppingBag className="h-5 w-5" aria-hidden="true" /></div></div>
      <CartView shippingFee={settings.shippingFee} freeShippingThreshold={settings.freeShippingThreshold} />
      {session?.role === 'customer' && <CustomerOrderStatuses orders={recentOrders} title="Theo dõi đơn hàng" />}
    </div>
  )
}
