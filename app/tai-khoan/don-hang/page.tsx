import { redirect } from 'next/navigation'
import type { RowDataPacket } from 'mysql2/promise'
import { getSession } from '@/lib/session'
import pool from '@/lib/db'
import { CustomerOrderStatuses, type CustomerOrderStatus } from '@/components/orders/customer-order-statuses'

export default async function CustomerOrdersPage() {
  const session = await getSession()
  if (!session) redirect('/dang-nhap')
  if (session.role !== 'customer') redirect('/admin')
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, code, status, payment_status, total, DATE_FORMAT(created_at, '%d/%m/%Y %H:%i') AS created_at
     FROM orders WHERE user_id = ? ORDER BY created_at DESC`, [session.userId])
  const orders: CustomerOrderStatus[] = rows.map((row) => ({ id: String(row.id), code: String(row.code), status: String(row.status), payment_status: String(row.payment_status), total: Number(row.total), created_at: String(row.created_at) }))
  return <main className="min-h-[70vh] bg-background px-4 py-12"><div className="mx-auto max-w-5xl"><CustomerOrderStatuses orders={orders} title="Tất cả đơn hàng" showAllLink={false} /></div></main>
}
