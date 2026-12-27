import { redirect } from 'next/navigation'
import type { RowDataPacket } from 'mysql2/promise'
import { AdminShell } from '@/components/admin/admin-shell'
import { OrderRequestsManager } from '@/components/admin/order-requests-manager'
import pool from '@/lib/db'
import { getSession } from '@/lib/session'
import { getCurrentAdminSession } from '@/lib/admin-server'

export default async function OrderRequestsPage() {
  const admin = await getCurrentAdminSession(await getSession())
  if (!admin) redirect('/dang-nhap')
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT r.id, r.order_id, r.request_type, r.reason, r.status AS request_status, r.admin_note,
      DATE_FORMAT(r.created_at, '%d/%m/%Y %H:%i') AS requested_at,
      o.code, o.status AS order_status, o.payment_status, o.payment_method, o.subtotal, o.shipping_fee, o.discount_amount, o.total,
      o.recipient_name, o.phone, o.email, u.phone AS account_phone, o.shipping_address, o.note,
      DATE_FORMAT(o.created_at, '%d/%m/%Y %H:%i') AS order_created_at
     FROM customer_order_requests r
     JOIN orders o ON o.id = r.order_id
     LEFT JOIN users u ON u.id = r.user_id
     ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 200`)
  const requestIds = rows.map((row) => Number(row.id))
  const orderIds = [...new Set(rows.map((row) => String(row.order_id)))]
  let orderItems: RowDataPacket[] = []
  if (orderIds.length) {
    const [itemRows] = await pool.query<RowDataPacket[]>(
      `SELECT order_id, product_name, color_name, size_name, unit_price, quantity
       FROM order_items WHERE order_id IN (?) ORDER BY id`,
      [orderIds],
    )
    orderItems = itemRows
  }
  let attachments: RowDataPacket[] = []
  if (requestIds.length) {
    try {
      const [attachmentRows] = await pool.execute<RowDataPacket[]>(
        `SELECT id, request_id, original_name, media_type FROM customer_order_request_attachments
         WHERE request_id IN (${requestIds.map(() => '?').join(', ')}) ORDER BY created_at, id`, requestIds,
      )
      attachments = attachmentRows
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
      if (code !== 'ER_NO_SUCH_TABLE') throw error
    }
  }
  return <AdminShell activeHref="/admin/yeu-cau-don-hang" breadcrumb="Đơn hàng / Yêu cầu khách hàng" title="Yêu cầu hủy và hoàn trả">
    <header className="mb-5"><h1 className="font-serif text-3xl">Yêu cầu hủy / hoàn trả</h1><p className="mt-2 text-sm text-neutral-500">Chấp nhận yêu cầu hủy sẽ hủy đơn và hoàn sản phẩm vào tồn kho. Với yêu cầu hoàn trả, ghi rõ hướng dẫn hoặc cách hoàn tiền trong ghi chú.</p></header>
    <OrderRequestsManager requests={rows.map((row) => ({ id: Number(row.id), request_type: String(row.request_type), reason: String(row.reason), status: String(row.request_status), admin_note: row.admin_note ? String(row.admin_note) : null, created_at: String(row.requested_at), code: String(row.code), order_status: String(row.order_status), payment_status: String(row.payment_status), payment_method: String(row.payment_method), order_created_at: String(row.order_created_at), recipient_name: String(row.recipient_name ?? 'Khách hàng'), phone: String(row.phone ?? ''), account_phone: row.account_phone ? String(row.account_phone) : null, email: String(row.email ?? ''), shipping_address: String(row.shipping_address ?? ''), note: row.note ? String(row.note) : null, subtotal: Number(row.subtotal), shipping_fee: Number(row.shipping_fee), discount_amount: Number(row.discount_amount), total: Number(row.total), items: orderItems.filter((item) => String(item.order_id) === String(row.order_id)).map((item) => ({ product_name: String(item.product_name), color_name: String(item.color_name), size_name: String(item.size_name), unit_price: Number(item.unit_price), quantity: Number(item.quantity) })), attachments: attachments.filter((attachment) => Number(attachment.request_id) === Number(row.id)).map((attachment) => ({ id: String(attachment.id), name: String(attachment.original_name), media_type: String(attachment.media_type), url: `/api/tai-khoan/don-hang/dinh-kem/${attachment.id}` })) }))} />
  </AdminShell>
}
