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
      o.code, o.status AS order_status, o.payment_status, o.total,
      o.recipient_name, u.email
     FROM customer_order_requests r
     JOIN orders o ON o.id = r.order_id
     LEFT JOIN users u ON u.id = r.user_id
     ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 200`)
  return <AdminShell activeHref="/admin/yeu-cau-don-hang" breadcrumb="Đơn hàng / Yêu cầu khách hàng" title="Yêu cầu hủy và đổi trả">
    <header className="mb-5"><h1 className="font-serif text-3xl">Yêu cầu hủy / đổi trả</h1><p className="mt-2 text-sm text-neutral-500">Chấp nhận yêu cầu hủy sẽ hủy đơn và hoàn sản phẩm vào tồn kho. Với yêu cầu đổi trả, ghi rõ hướng dẫn hoặc cách hoàn tiền trong ghi chú.</p></header>
    <OrderRequestsManager requests={rows.map((row) => ({ id: Number(row.id), request_type: String(row.request_type), reason: String(row.reason), status: String(row.request_status), admin_note: row.admin_note ? String(row.admin_note) : null, created_at: String(row.requested_at), code: String(row.code), order_status: String(row.order_status), payment_status: String(row.payment_status), recipient_name: String(row.recipient_name ?? 'Khách hàng'), email: String(row.email ?? '') }))} />
  </AdminShell>
}
