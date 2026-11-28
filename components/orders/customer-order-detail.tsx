'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { createOrderRequest, type ProfileActionState } from '@/app/tai-khoan/actions'
import { formatPrice } from '@/lib/format'

type HistoryItem = { status: string; payment_status: string; note: string | null; created_at: string }
type CustomerRequest = { request_type: string; reason: string; status: string; admin_note: string | null; created_at: string }

const statusNames: Record<string, string> = { pending: 'Đang xử lý', confirmed: 'Đã xác nhận', shipping: 'Đang giao', completed: 'Đã giao', cancelled: 'Đã hủy' }
const paymentNames: Record<string, string> = { unpaid: 'Chưa thanh toán', paid: 'Đã thanh toán', refunded: 'Đã hoàn tiền' }

export function CustomerOrderDetail({ orderId, status, items, history, requests, canCancel, canReturn }: {
  orderId: string
  status: string
  items: { product_name: string; color_name: string; size_name: string; unit_price: number; quantity: number }[]
  history: HistoryItem[]
  requests: CustomerRequest[]
  canCancel: boolean
  canReturn: boolean
}) {
  const [requestType, setRequestType] = useState<'cancel' | 'return' | null>(null)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!requestType) return
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '')
    const kind = requestType
    startTransition(async () => {
      const result: ProfileActionState = await createOrderRequest(orderId, kind, reason)
      setMessage(result.message)
      setFailed(!result.ok)
      if (result.ok) setRequestType(null)
    })
  }

  return <div className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_.8fr]">
    <section className="rounded-xl border border-border p-6"><h2 className="text-lg font-semibold">Sản phẩm trong đơn</h2><ul className="mt-4 divide-y divide-border">{items.map((item, index) => <li key={`${item.product_name}-${index}`} className="flex justify-between gap-4 py-3 text-sm"><div><p className="font-medium">{item.product_name}</p><p className="mt-1 text-muted-foreground">Màu {item.color_name} · Size {item.size_name} · SL {item.quantity}</p></div><p className="shrink-0">{formatPrice(item.unit_price * item.quantity)}</p></li>)}</ul></section>
    <section className="rounded-xl border border-border p-6"><h2 className="text-lg font-semibold">Lịch sử đơn hàng</h2>{history.length ? <ol className="mt-4 space-y-4 border-l border-border pl-4">{history.map((event, index) => <li key={`${event.created_at}-${index}`} className="relative text-sm"><span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-primary" /><p className="font-medium">{statusNames[event.status] ?? event.status} · {paymentNames[event.payment_status] ?? event.payment_status}</p>{event.note && <p className="mt-1 text-muted-foreground">{event.note}</p>}<time className="mt-1 block text-xs text-muted-foreground">{event.created_at}</time></li>)}</ol> : <p className="mt-3 text-sm text-muted-foreground">Chưa có lịch sử cập nhật.</p>}</section>
    <section className="rounded-xl border border-border p-6 lg:col-span-2"><h2 className="text-lg font-semibold">Yêu cầu hủy / đổi trả</h2>
      {requests.length > 0 && <ul className="mt-4 divide-y divide-border border-y border-border">{requests.map((request, index) => <li key={`${request.created_at}-${index}`} className="py-3 text-sm"><p className="font-medium">{request.request_type === 'cancel' ? 'Yêu cầu hủy đơn' : 'Yêu cầu đổi / trả'} · {request.status === 'pending' ? 'Đang chờ' : request.status === 'approved' ? 'Đã chấp nhận' : 'Đã từ chối'}</p><p className="mt-1 text-muted-foreground">{request.reason}</p>{request.admin_note && <p className="mt-1">Phản hồi: {request.admin_note}</p>}</li>)}</ul>}
      {!requestType && <div className="mt-4 flex flex-wrap gap-3">{canCancel && <button type="button" onClick={() => setRequestType('cancel')} className="border border-border px-4 py-2 text-sm">Yêu cầu hủy đơn</button>}{canReturn && <button type="button" onClick={() => setRequestType('return')} className="border border-border px-4 py-2 text-sm">Yêu cầu đổi / trả</button>}{!canCancel && !canReturn && <p className="text-sm text-muted-foreground">Đơn hàng hiện không đủ điều kiện gửi yêu cầu mới.</p>}</div>}
      {requestType && <form onSubmit={submit} className="mt-4 grid gap-3"><label className="grid gap-1 text-sm">Lý do<textarea name="reason" required minLength={5} maxLength={1000} rows={4} className="border border-input bg-background p-3" placeholder="Mô tả lý do để cửa hàng hỗ trợ nhanh hơn" /></label><div className="flex gap-3"><button disabled={pending} className="bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50">{pending ? 'Đang gửi...' : 'Gửi yêu cầu'}</button><button type="button" disabled={pending} onClick={() => setRequestType(null)} className="border border-border px-4 py-2 text-sm">Hủy</button></div></form>}
      {message && <p role={failed ? 'alert' : 'status'} className={`mt-3 text-sm ${failed ? 'text-destructive' : 'text-emerald-700'}`}>{message}</p>}
    </section>
  </div>
}
