import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { RowDataPacket } from 'mysql2/promise'
import { getSession } from '@/lib/session'
import pool from '@/lib/db'
import { formatPrice } from '@/lib/format'
import { ArrowLeft, MapPin, ReceiptText } from 'lucide-react'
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
    pool.execute<RowDataPacket[]>("SELECT id, request_type, reason, status, admin_note, DATE_FORMAT(created_at, '%d/%m/%Y %H:%i') AS created_at FROM customer_order_requests WHERE order_id = ? AND user_id = ? ORDER BY created_at DESC", [id, session.userId]),
  ])
  let attachments: RowDataPacket[] = []
  let attachmentsEnabled = true
  try {
    const [attachmentRows] = await pool.execute<RowDataPacket[]>("SELECT id, request_id, original_name, media_type FROM customer_order_request_attachments WHERE order_id = ? AND user_id = ? AND request_id IS NOT NULL ORDER BY created_at, id", [id, session.userId])
    attachments = attachmentRows
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
    if (code !== 'ER_NO_SUCH_TABLE') throw error
    attachmentsEnabled = false
  }
  const settings = await getStoreSettings()
  const pendingRequest = requests.some((request) => request.status === 'pending')
  const canCancel = !pendingRequest && ['pending', 'confirmed'].includes(order.status)
  const canReturn = !pendingRequest && order.status === 'completed' && Number(order.days_since) <= settings.returnDays
  const statusLabel: Record<string, string> = { pending: 'Đang xử lý', confirmed: 'Đã xác nhận', shipping: 'Đang giao', completed: 'Đã giao', cancelled: 'Đã hủy' }
  const payLabel: Record<string, string> = { unpaid: 'Chưa thanh toán', paid: 'Đã thanh toán', refunded: 'Đã hoàn tiền' }
  const methodLabel: Record<string, string> = { cod: 'Thanh toán khi nhận hàng (COD)', sepay: 'Chuyển khoản ngân hàng (SePay)' }

  return <main className="min-h-[70vh] bg-background px-4 py-8 sm:py-12"><div className="mx-auto max-w-6xl">
    <Link href="/tai-khoan" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Tài khoản của tôi</Link>
    <header className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-[0_12px_40px_-30px_rgba(45,39,28,.4)] sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-5"><div><p className="text-xs font-medium uppercase tracking-[.18em] text-muted-foreground">Chi tiết đơn hàng</p><h1 className="mt-1 font-serif text-3xl sm:text-4xl">#{order.code}</h1><p className="mt-2 text-sm text-muted-foreground">Đặt ngày {new Date(`${order.created_at.replace(' ', 'T')}Z`).toLocaleString('vi-VN')}</p></div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-primary/10 px-3.5 py-2 text-sm font-medium text-primary">{statusLabel[order.status] ?? order.status}</span><span className="rounded-full bg-secondary px-3.5 py-2 text-sm text-secondary-foreground">{payLabel[order.payment_status] ?? order.payment_status}</span></div></div>
    </header>
    <CustomerOrderDetail orderId={id} status={order.status} items={items.map((item) => ({ product_name: String(item.product_name), color_name: String(item.color_name), size_name: String(item.size_name), unit_price: Number(item.unit_price), quantity: Number(item.quantity) }))} history={history.map((event) => ({ status: String(event.status), payment_status: String(event.payment_status), note: event.note ? String(event.note) : null, created_at: String(event.created_at) }))} requests={requests.map((request) => ({ request_type: String(request.request_type), reason: String(request.reason), status: String(request.status), admin_note: request.admin_note ? String(request.admin_note) : null, created_at: String(request.created_at), attachments: attachments.filter((attachment) => String(attachment.request_id) === String(request.id)).map((attachment) => ({ id: String(attachment.id), name: String(attachment.original_name), media_type: String(attachment.media_type), url: `/api/tai-khoan/don-hang/dinh-kem/${attachment.id}` })) }))} canCancel={canCancel} canReturn={canReturn} attachmentsEnabled={attachmentsEnabled} />
    <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_.7fr]">
      <section className="rounded-2xl border border-border bg-card p-5 shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)] sm:p-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary"><MapPin className="h-4 w-4 text-primary" aria-hidden="true" /></span><div><h2 className="font-serif text-xl">Thông tin giao hàng</h2><p className="text-xs text-muted-foreground">Địa chỉ nhận đơn hàng</p></div></div><p className="mt-5 font-medium">{order.recipient_name}<span className="mx-2 text-muted-foreground">·</span>{order.phone}</p><p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{order.shipping_address}</p>{order.note && <p className="mt-3 rounded-xl bg-secondary/70 p-3 text-sm">Ghi chú: {order.note}</p>}</section>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)] sm:p-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary"><ReceiptText className="h-4 w-4 text-primary" aria-hidden="true" /></span><div><h2 className="font-serif text-xl">Thanh toán</h2><p className="text-xs text-muted-foreground">{methodLabel[order.payment_method] ?? order.payment_method}</p></div></div><dl className="mt-5 grid gap-3 text-sm"><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Tạm tính</dt><dd>{formatPrice(order.subtotal)}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Phí giao hàng</dt><dd>{formatPrice(order.shipping_fee)}</dd></div>{Number(order.discount_amount) > 0 && <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Giảm giá</dt><dd>−{formatPrice(order.discount_amount)}</dd></div>}<div className="mt-1 flex justify-between gap-4 border-t border-border pt-4 font-semibold"><dt>Tổng cộng</dt><dd className="text-base">{formatPrice(order.total)}</dd></div></dl></section>
    </div>
  </div></main>
}
