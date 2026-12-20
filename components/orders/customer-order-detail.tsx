'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { Clock3, PackageCheck, RotateCcw } from 'lucide-react'
import { createOrderRequest, type ProfileActionState } from '@/app/tai-khoan/actions'
import { formatPrice } from '@/lib/format'

type HistoryItem = { status: string; payment_status: string; note: string | null; created_at: string }
type CustomerRequest = { request_type: string; reason: string; status: string; admin_note: string | null; created_at: string; attachments: { id: string; name: string; media_type: string; url: string }[] }

const statusNames: Record<string, string> = { pending: 'Đang xử lý', confirmed: 'Đã xác nhận', shipping: 'Đang giao', completed: 'Đã giao', cancelled: 'Đã hủy' }
const paymentNames: Record<string, string> = { unpaid: 'Chưa thanh toán', paid: 'Đã thanh toán', refunded: 'Đã hoàn tiền' }
const cardClass = 'rounded-2xl border border-border bg-card p-5 shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)] sm:p-6'

export function CustomerOrderDetail({ orderId, status, items, history, requests, canCancel, canReturn, attachmentsEnabled }: {
  orderId: string
  status: string
  items: { product_name: string; color_name: string; size_name: string; unit_price: number; quantity: number }[]
  history: HistoryItem[]
  requests: CustomerRequest[]
  canCancel: boolean
  canReturn: boolean
  attachmentsEnabled: boolean
}) {
  const [requestType, setRequestType] = useState<'cancel' | 'return' | null>(null)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!requestType) return
    const formData = new FormData(event.currentTarget)
    const reason = String(formData.get('reason') ?? '')
    const files = formData.getAll('attachments').filter((entry): entry is File => entry instanceof File && entry.size > 0)
    if (files.length > 3) { setMessage('Bạn có thể đính kèm tối đa 3 tệp.'); setFailed(true); return }
    if (files.some((file) => file.size > 4 * 1024 * 1024)) { setMessage('Mỗi ảnh hoặc video tối đa 4 MB.'); setFailed(true); return }
    const kind = requestType
    startTransition(async () => {
      const attachmentIds: string[] = []
      const cleanupUploads = async () => Promise.all(attachmentIds.map((id) => fetch(`/api/tai-khoan/don-hang/dinh-kem/${id}`, { method: 'DELETE' }).catch(() => undefined)))
      try {
        for (const file of files) {
          const upload = new FormData()
          upload.set('orderId', orderId)
          upload.set('file', file)
          const response = await fetch('/api/tai-khoan/don-hang/dinh-kem', { method: 'POST', body: upload })
          const uploaded = await response.json() as { id?: string; error?: string }
          if (!response.ok || !uploaded.id) throw new Error(uploaded.error ?? 'Không thể tải tệp đính kèm lên.')
          attachmentIds.push(uploaded.id)
        }
        const result: ProfileActionState = await createOrderRequest(orderId, kind, reason, attachmentIds)
        setMessage(result.message)
        setFailed(!result.ok)
        if (result.ok) setRequestType(null)
        else await cleanupUploads()
      } catch (error) {
        await cleanupUploads()
        setMessage(error instanceof Error ? error.message : 'Không thể gửi yêu cầu lúc này.')
        setFailed(true)
      }
    })
  }

  return <div className="mt-8 grid items-start gap-5 lg:grid-cols-[1.3fr_.7fr]">
    <section className={cardClass}>
      <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-[.16em] text-muted-foreground">Đơn hàng của bạn</p><h2 className="mt-1 font-serif text-xl">Sản phẩm trong đơn</h2></div><PackageCheck className="h-5 w-5 text-primary" aria-hidden="true" /></div>
      <ul className="mt-5 divide-y divide-border">{items.map((item, index) => <li key={`${item.product_name}-${index}`} className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"><div className="flex min-w-0 gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-xs font-semibold text-muted-foreground">{String(index + 1).padStart(2, '0')}</span><div className="min-w-0"><p className="font-medium leading-snug">{item.product_name}</p><p className="mt-1.5 text-sm text-muted-foreground">Màu {item.color_name}<span className="mx-1.5">·</span>Size {item.size_name}<span className="mx-1.5">·</span>SL {item.quantity}</p></div></div><p className="shrink-0 text-right text-sm font-medium">{formatPrice(item.unit_price * item.quantity)}</p></li>)}</ul>
    </section>

    <section className={cardClass}>
      <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-[.16em] text-muted-foreground">Cập nhật mới nhất</p><h2 className="mt-1 font-serif text-xl">Lịch sử đơn hàng</h2></div><Clock3 className="h-5 w-5 text-primary" aria-hidden="true" /></div>
      {history.length ? <ol className="mt-5 space-y-0">{history.map((event, index) => <li key={`${event.created_at}-${index}`} className="relative flex gap-3 pb-5 last:pb-0"><span className="relative flex w-4 shrink-0 justify-center"><span className={`mt-1 h-2.5 w-2.5 rounded-full ring-4 ring-card ${index === history.length - 1 ? 'bg-primary' : 'bg-border'}`} />{index < history.length - 1 && <span className="absolute top-4 bottom-0 w-px bg-border" />}</span><div className="min-w-0"><p className="text-sm font-semibold">{statusNames[event.status] ?? event.status}<span className="mx-1.5 text-muted-foreground">·</span><span className="font-normal text-muted-foreground">{paymentNames[event.payment_status] ?? event.payment_status}</span></p>{event.note && <p className="mt-1 text-sm text-muted-foreground">{event.note}</p>}<time className="mt-1.5 block text-xs text-muted-foreground">{event.created_at}</time></div></li>)}</ol> : <p className="mt-4 text-sm text-muted-foreground">Chưa có lịch sử cập nhật.</p>}
    </section>

    <section className={`${cardClass} lg:col-span-2`}>
      <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary"><RotateCcw className="h-4 w-4 text-primary" aria-hidden="true" /></span><div><h2 className="font-serif text-xl">Hỗ trợ đơn hàng</h2><p className="mt-0.5 text-sm text-muted-foreground">Hủy đơn và hoàn trả hàng là hai yêu cầu riêng biệt.</p></div></div>
      {requests.length > 0 && <div className="mt-5 rounded-xl border border-border px-4"><h3 className="border-b border-border py-3 text-sm font-medium">Yêu cầu đã gửi</h3><ul className="divide-y divide-border">{requests.map((request, index) => <li key={`${request.created_at}-${index}`} className="py-3.5 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{request.request_type === 'cancel' ? 'Yêu cầu hủy đơn' : 'Yêu cầu hoàn trả'}</p><span className="rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground">{request.status === 'pending' ? 'Đang chờ' : request.status === 'approved' ? 'Đã chấp nhận' : 'Đã từ chối'}</span></div><p className="mt-2 text-muted-foreground">{request.reason}</p>{request.attachments.length > 0 && <div className="mt-3 flex flex-wrap gap-3">{request.attachments.map((attachment) => attachment.media_type.startsWith('video/') ? <video key={attachment.id} src={attachment.url} controls preload="metadata" className="max-h-48 max-w-full rounded-lg border border-border" aria-label={attachment.name} /> : <a key={attachment.id} href={attachment.url} target="_blank" rel="noreferrer" title={attachment.name}><img src={attachment.url} alt={attachment.name} className="h-24 w-24 rounded-lg border border-border object-cover" /></a>)}</div>}{request.admin_note && <p className="mt-1.5">Phản hồi: {request.admin_note}</p>}<time className="mt-2 block text-xs text-muted-foreground">{request.created_at}</time></li>)}</ul></div>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col items-start rounded-xl border border-border p-4"><h3 className="font-medium">Hủy đơn hàng</h3><p className="mt-1.5 min-h-10 text-xs leading-relaxed text-muted-foreground">{canCancel ? 'Chỉ áp dụng khi đơn đang chờ xử lý hoặc đã xác nhận.' : status === 'shipping' ? 'Đơn đã chuyển sang giao hàng nên không thể yêu cầu hủy.' : status === 'completed' ? 'Đơn đã giao. Bạn có thể gửi yêu cầu hoàn trả.' : status === 'cancelled' ? 'Đơn hàng này đã được hủy.' : 'Đơn hiện không đủ điều kiện hủy hoặc đã có yêu cầu đang chờ.'}</p><button type="button" disabled={!canCancel || pending || Boolean(requestType)} onClick={() => setRequestType('cancel')} className="mt-3 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40">Yêu cầu hủy đơn</button></div>
        <div className="flex flex-col items-start rounded-xl border border-border p-4"><h3 className="font-medium">Hoàn trả hàng</h3><p className="mt-1.5 min-h-10 text-xs leading-relaxed text-muted-foreground">{canReturn ? 'Đơn đã giao và còn trong thời hạn hỗ trợ hoàn trả.' : status !== 'completed' ? 'Chỉ có thể yêu cầu hoàn trả sau khi đơn đã giao.' : 'Đơn đã quá thời hạn hỗ trợ hoàn trả hoặc đang có yêu cầu chờ xử lý.'}</p><button type="button" disabled={!canReturn || pending || Boolean(requestType)} onClick={() => setRequestType('return')} className="mt-3 rounded-full border border-border px-5 py-2.5 text-sm font-medium transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40">Yêu cầu hoàn trả</button></div>
      </div>
      {requestType && <form onSubmit={submit} className="mt-5 grid gap-3 rounded-xl bg-secondary/50 p-4"><p className="font-medium">{requestType === 'cancel' ? 'Gửi yêu cầu hủy đơn' : 'Gửi yêu cầu hoàn trả'}</p><label className="grid gap-2 text-sm font-medium">Lý do yêu cầu<textarea name="reason" required minLength={5} maxLength={1000} rows={4} className="resize-y rounded-xl border border-input bg-background p-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Chia sẻ lý do với cửa hàng (tối thiểu 5 ký tự)" /></label>{requestType === 'return' && (attachmentsEnabled ? <label className="grid gap-2 text-sm font-medium">Ảnh hoặc video minh chứng <span className="text-xs font-normal text-muted-foreground">Không bắt buộc · Tối đa 3 tệp, 4 MB mỗi tệp · JPG, PNG, WebP, MP4, WebM</span><input type="file" name="attachments" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="block w-full rounded-lg border border-input bg-background p-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2" /></label> : <p className="text-xs text-amber-700">Cần chạy migration 026 để bật đính kèm ảnh / video. Bạn vẫn có thể gửi yêu cầu bằng nội dung văn bản.</p>)}<div className="flex gap-3"><button disabled={pending} className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">{pending ? 'Đang tải tệp và gửi...' : 'Gửi yêu cầu'}</button><button type="button" disabled={pending} onClick={() => setRequestType(null)} className="rounded-full border border-border px-5 py-2.5 text-sm disabled:opacity-50">Đóng</button></div></form>}
      {message && <p role={failed ? 'alert' : 'status'} className={`mt-3 text-sm ${failed ? 'text-destructive' : 'text-emerald-700'}`}>{message}</p>}
    </section>
  </div>
}
