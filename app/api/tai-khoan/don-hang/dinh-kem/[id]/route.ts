import { readFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import { del, get } from '@vercel/blob'
import type { RowDataPacket } from 'mysql2/promise'
import { NextResponse } from 'next/server'
import pool from '@/lib/db'
import { getSession } from '@/lib/session'
import { getCurrentAdminSession } from '@/lib/admin-server'
import { isSameOriginRequest } from '@/lib/request-security'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  const admin = await getCurrentAdminSession(session)
  if (!session) return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return new Response('Not found', { status: 404 })

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, user_id, request_id, storage_type, storage_key, media_type, size_bytes
     FROM customer_order_request_attachments WHERE id = ? LIMIT 1`, [id],
  )
  const attachment = rows[0]
  const ownsFile = session.role === 'customer' && String(attachment?.user_id) === session.userId
  if (!attachment || (!ownsFile && !admin) || (admin && !ownsFile && attachment.request_id == null)) {
    return new Response('Not found', { status: 404 })
  }

  const headers = new Headers({
    'Content-Type': String(attachment.media_type),
    'Content-Length': String(attachment.size_bytes),
    'Content-Disposition': 'inline',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  })
  if (attachment.storage_type === 'local') {
    const storageKey = String(attachment.storage_key)
    if (!/^[0-9a-f-]+\.(?:jpg|png|webp|mp4|webm)$/i.test(storageKey)) return new Response('Not found', { status: 404 })
    try {
      const file = await readFile(path.join(process.cwd(), '.data', 'customer-order-requests', storageKey))
      return new Response(file, { headers })
    } catch { return new Response('Not found', { status: 404 }) }
  }

  const token = process.env.ORDER_EVIDENCE_BLOB_READ_WRITE_TOKEN?.trim()
  if (!token) return NextResponse.json({ error: 'Kho lưu tệp riêng chưa được cấu hình.' }, { status: 503 })
  try {
    const blob = await get(String(attachment.storage_key), { access: 'private', token })
    if (!blob || blob.statusCode !== 200) return new Response('Not found', { status: 404 })
    return new Response(blob.stream, { headers })
  } catch (error) {
    console.error('Order evidence read failed:', error instanceof Error ? error.name : 'Unknown error')
    return NextResponse.json({ error: 'Không thể tải tệp đính kèm.' }, { status: 503 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Yêu cầu không hợp lệ.' }, { status: 403 })
  const session = await getSession()
  if (!session || session.role !== 'customer') return NextResponse.json({ error: 'Vui lòng đăng nhập bằng tài khoản khách hàng.' }, { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return new Response(null, { status: 404 })
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT storage_type, storage_key FROM customer_order_request_attachments WHERE id = ? AND user_id = ? AND request_id IS NULL LIMIT 1',
    [id, session.userId],
  )
  const attachment = rows[0]
  if (!attachment) return new Response(null, { status: 204 })
  try {
    if (attachment.storage_type === 'local') {
      const storageKey = String(attachment.storage_key)
      if (/^[0-9a-f-]+\.(?:jpg|png|webp|mp4|webm)$/i.test(storageKey)) {
        await unlink(path.join(process.cwd(), '.data', 'customer-order-requests', storageKey)).catch(() => undefined)
      }
    } else {
      const token = process.env.ORDER_EVIDENCE_BLOB_READ_WRITE_TOKEN?.trim()
      if (!token) return NextResponse.json({ error: 'Kho lưu tệp riêng chưa được cấu hình.' }, { status: 503 })
      await del(String(attachment.storage_key), { token })
    }
    await pool.execute('DELETE FROM customer_order_request_attachments WHERE id = ? AND user_id = ? AND request_id IS NULL', [id, session.userId])
    return new Response(null, { status: 204 })
  } catch (error) {
    console.error('Order evidence cleanup failed:', error instanceof Error ? error.name : 'Unknown error')
    return NextResponse.json({ error: 'Không thể xóa tệp tải lên tạm thời.' }, { status: 503 })
  }
}
