import { randomUUID } from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { del, put } from '@vercel/blob'
import { NextResponse } from 'next/server'
import type { RowDataPacket } from 'mysql2/promise'
import pool from '@/lib/db'
import { getSession } from '@/lib/session'
import { getStoreSettings } from '@/lib/store-settings'
import { isSameOriginRequest } from '@/lib/request-security'

export const runtime = 'nodejs'

const MAX_FILE_SIZE = 4 * 1024 * 1024
const mediaTypes = {
  'image/jpeg': { extension: 'jpg', signature: (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  'image/png': { extension: 'png', signature: (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 },
  'image/webp': { extension: 'webp', signature: (bytes: Uint8Array) => String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP' },
  'video/mp4': { extension: 'mp4', signature: (bytes: Uint8Array) => String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp' },
  'video/webm': { extension: 'webm', signature: (bytes: Uint8Array) => bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3 },
} as const

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Yêu cầu không hợp lệ.' }, { status: 403 })
  const session = await getSession()
  if (!session || session.role !== 'customer') return NextResponse.json({ error: 'Vui lòng đăng nhập bằng tài khoản khách hàng.' }, { status: 401 })

  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: 'Dữ liệu tải lên không hợp lệ.' }, { status: 400 }) }
  const orderId = String(form.get('orderId') ?? '')
  const file = form.get('file')
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(orderId) || !file || typeof file === 'string' || file.size === 0) {
    return NextResponse.json({ error: 'Vui lòng chọn tệp đính kèm hợp lệ.' }, { status: 400 })
  }
  if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: 'Mỗi ảnh hoặc video tối đa 4 MB.' }, { status: 413 })
  const format = mediaTypes[file.type as keyof typeof mediaTypes]
  if (!format) return NextResponse.json({ error: 'Chỉ hỗ trợ JPG, PNG, WebP, MP4 hoặc WebM.' }, { status: 415 })
  const buffer = Buffer.from(await file.arrayBuffer())
  if (!format.signature(buffer)) return NextResponse.json({ error: 'Nội dung tệp không khớp với định dạng đã chọn.' }, { status: 415 })

  const [[orderRows], [pendingRows], [attachmentRows]] = await Promise.all([
    pool.execute<RowDataPacket[]>(`SELECT o.id, o.status,
      (SELECT DATEDIFF(NOW(), MAX(h.created_at)) FROM order_status_history h WHERE h.order_id = o.id AND h.status = 'completed') AS delivered_days_ago
      FROM orders o WHERE o.id = ? AND o.user_id = ? LIMIT 1`, [orderId, session.userId]),
    pool.execute<RowDataPacket[]>("SELECT id FROM customer_order_requests WHERE order_id = ? AND status = 'pending' LIMIT 1", [orderId]),
    pool.execute<RowDataPacket[]>("SELECT COUNT(*) AS total FROM customer_order_request_attachments WHERE order_id = ? AND user_id = ? AND request_id IS NULL AND created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)", [orderId, session.userId]),
  ])
  const order = orderRows[0]
  const settings = await getStoreSettings()
  if (!order || order.status !== 'completed' || order.delivered_days_ago == null || Number(order.delivered_days_ago) > settings.returnDays || pendingRows.length) {
    return NextResponse.json({ error: 'Chỉ có thể đính kèm tệp cho yêu cầu hoàn trả đơn đã giao và đủ điều kiện.' }, { status: 409 })
  }
  if (Number(attachmentRows[0]?.total ?? 0) >= 3) return NextResponse.json({ error: 'Mỗi yêu cầu hoàn trả được đính kèm tối đa 3 tệp.' }, { status: 409 })

  const attachmentId = randomUUID()
  const objectName = `${attachmentId}.${format.extension}`
  let storageType: 'local' | 'blob'
  let storageKey: string
  if (process.env.NODE_ENV === 'development') {
    const directory = path.join(process.cwd(), '.data', 'customer-order-requests')
    try {
      await mkdir(directory, { recursive: true })
      await writeFile(path.join(directory, objectName), buffer, { flag: 'wx' })
      storageType = 'local'
      storageKey = objectName
    } catch (error) {
      console.error('Order evidence local upload failed:', error instanceof Error ? error.name : 'Unknown error')
      return NextResponse.json({ error: 'Không thể lưu tệp đính kèm.' }, { status: 500 })
    }
  } else {
    const token = process.env.ORDER_EVIDENCE_BLOB_READ_WRITE_TOKEN?.trim()
    if (!token) return NextResponse.json({ error: 'Kho lưu tệp riêng chưa được cấu hình.' }, { status: 503 })
    try {
      const blob = await put(`order-evidence/${objectName}`, buffer, { access: 'private', token, contentType: file.type, addRandomSuffix: false })
      storageType = 'blob'
      storageKey = blob.url
    } catch (error) {
      console.error('Order evidence Blob upload failed:', error instanceof Error ? error.name : 'Unknown error')
      return NextResponse.json({ error: 'Không thể lưu tệp. Hãy kiểm tra kho Blob riêng rồi thử lại.' }, { status: 503 })
    }
  }

  try {
    await pool.execute(
      `INSERT INTO customer_order_request_attachments
       (id, order_id, user_id, storage_type, storage_key, media_type, original_name, size_bytes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [attachmentId, orderId, session.userId, storageType, storageKey, file.type, file.name.slice(0, 255), file.size],
    )
  } catch (error) {
    if (storageType === 'local') await unlink(path.join(process.cwd(), '.data', 'customer-order-requests', storageKey)).catch(() => undefined)
    else if (process.env.ORDER_EVIDENCE_BLOB_READ_WRITE_TOKEN) await del(storageKey, { token: process.env.ORDER_EVIDENCE_BLOB_READ_WRITE_TOKEN.trim() }).catch(() => undefined)
    console.error('Order evidence metadata save failed:', error instanceof Error ? error.name : 'Unknown error')
    return NextResponse.json({ error: 'Không thể lưu thông tin tệp đính kèm.' }, { status: 500 })
  }
  return NextResponse.json({ id: attachmentId, name: file.name, mediaType: file.type, url: `/api/tai-khoan/don-hang/dinh-kem/${attachmentId}` })
}
