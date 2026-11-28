import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { RowDataPacket } from 'mysql2/promise'
import { getSession } from '@/lib/session'
import pool from '@/lib/db'
import { formatPrice } from '@/lib/format'
import { getStoreSettings } from '@/lib/store-settings'
import { CustomerOrderDetail } from '@/components/orders/customer-order-detail'

type OrderRow = RowDataPacket & { id: string; code: string; status: string; payment_status: string; payment_method: string; total: number; subtotal: number; shipping_fee: number; discount_amount: number; recipient_name: string; phone: string; email: string; shipping_address: string; note: string | null; created_at: string; days_since: number }

export default async function CustomerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) redirect('/dang-nhap')
  if (session.role !== 'customer') redirect('/admin')
  const { id } = await params
  const [orders] = await pool.execute<OrderRow[]>(
    `SELECT id, code, status, payment_status, payment_method, total, subtotal, shipping_fee, discount_amount,
      recipient_name, phone, email, shipping_address, note, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
      (SELECT DATEDIFF(NOW(), MAX(h.created_at)) FROM order_status_history h WHERE h.order_id = orders.id AND h.status = 'completed') AS days_since
     FROM orders WHERE id = ? AND user_id = ? LIMIT 1`, [id, session.userId])
  const order = orders[0]
  if (!order) notFound()
  const [[items], [history], [requests]] = await Promise.all([
    pool.execute<RowDataPacket[]>("SELECT product_name, color_name, size_name, unit_price, quantity FROM order_items WHERE order_id = ? ORDER BY id", [id]),
    pool.execute<RowDataPacket[]>("SELECT status, payment_status, note, DATE_FORMAT(created_at, '%d/%m/%Y %H:%i') AS created_at FROM order_status_history WHERE order_id = ? ORDER BY created_at, id", [id]),
    pool.execute<RowDataPacket[]>("SELECT request_type, reason, status, admin_note, DATE_FORMAT(created_at, '%d/%m/%Y %H:%i') AS created_at FROM customer_order_requests WHERE order_id = ? AND user_id = ? ORDER BY created_at DESC", [id, session.userId]),
  ])
  const settings = await getStoreSettings()
  const pendingRequest = requests.some((request) => request.status === 'pending')
  const canCancel = !pendingRequest && ['pending', 'confirmed'].includes(order.status)
  const canReturn = !pendingRequest && order.status === 'completed' && Number(order.days_since) <= settings.returnDays
  const statusLabel: Record<string, string> = { pending: 'Đang xử lý', confirmed: 'Đã xác nhận', shipping: 'Đang giao', completed: 'Đã giao', cancelled: 'Đã hủy' }
  const payLabel: Record<string, string> = { unpaid: 'Chưa thanh toán', paid: 'Đã thanh toán', refunded: 'Đã hoàn tiền' }

  return <main className="min-h-[70vh] bg-background px-4 py-12"><div className="mx-auto max-w-5xl">
    <Link href="/tai-khoan" className="text-sm underline underline-offset-4">← Tài khoản của tôi</Link>
    <div className="mt-5 flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">Đơn hàng đặt ngày {new Date(`${order.created_at.replace(' ', 'T')}Z`).toLocaleString('vi-VN')}</p><h1 className="mt-1 font-serif text-3xl">Đơn {order.code}</h1></div><div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-secondary px-3 py-2">Đơn hàng: {statusLabel[order.status] ?? order.status}</span><span className="rounded-full bg-secondary px-3 py-2">Thanh toán: {payLabel[order.payment_status] ?? order.payment_status}</span></div></div>
    <CustomerOrderDetail orderId={id} status={order.status} items={items.map((item) => ({ product_name: String(item.product_name), color_name: String(item.color_name), size_name: String(item.size_name), unit_price: Number(item.unit_price), quantity: Number(item.quantity) }))} history={history.map((event) => ({ status: String(event.status), payment_status: String(event.payment_status), note: event.note ? String(event.note) : null, created_at: String(event.created_at) }))} requests={requests.map((request) => ({ request_type: String(request.request_type), reason: String(request.reason), status: String(request.status), admin_note: request.admin_note ? String(request.admin_note) : null, created_at: String(request.created_at) }))} canCancel={canCancel} canReturn={canReturn} />
    <section className="mt-8 rounded-xl border border-border p-6"><h2 className="text-lg font-semibold">Thông tin giao hàng</h2><p className="mt-3 text-sm">{order.recipient_name} · {order.phone}</p><p className="mt-1 text-sm text-muted-foreground">{order.shipping_address}</p>{order.note && <p className="mt-2 text-sm">Ghi chú: {order.note}</p>}<dl className="mt-5 grid gap-2 border-t border-border pt-4 text-sm"><div className="flex justify-between"><dt>Tạm tính</dt><dd>{formatPrice(order.subtotal)}</dd></div><div className="flex justify-between"><dt>Phí giao hàng</dt><dd>{formatPrice(order.shipping_fee)}</dd></div>{Number(order.discount_amount) > 0 && <div className="flex justify-between"><dt>Giảm giá</dt><dd>−{formatPrice(order.discount_amount)}</dd></div>}<div className="flex justify-between border-t border-border pt-2 font-semibold"><dt>Tổng cộng</dt><dd>{formatPrice(order.total)}</dd></div></dl></section>
  </div></main>
}
