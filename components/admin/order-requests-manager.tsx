'use client'

import { useState, useTransition } from 'react'
import { resolveCustomerOrderRequest } from '@/app/admin/yeu-cau-don-hang/actions'

type RequestRow = { id: number; request_type: string; reason: string; status: string; admin_note: string | null; created_at: string; code: string; order_status: string; payment_status: string; recipient_name: string; email: string; attachments: { id: string; name: string; media_type: string; url: string }[] }

export function OrderRequestsManager({ requests }: { requests: RequestRow[] }) {
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  function resolve(formData: FormData) {
    startTransition(async () => {
      const result = await resolveCustomerOrderRequest(formData)
      setMessage(result.message)
      setFailed(!result.ok)
    })
  }
  return <>
    {message && <p role={failed ? 'alert' : 'status'} className={`mb-4 text-sm ${failed ? 'text-red-700' : 'text-emerald-700'}`}>{message}</p>}
    <div className="space-y-4">{requests.map((request) => <article key={request.id} className="rounded-xl border bg-white p-5">
      <div className="flex flex-wrap justify-between gap-3"><div><p className="font-medium">{request.request_type === 'cancel' ? 'Yêu cầu hủy' : 'Yêu cầu đổi / trả'} · Đơn {request.code}</p><p className="mt-1 text-sm text-neutral-500">{request.recipient_name} · {request.email} · {request.created_at}</p></div><span className="h-fit rounded-full bg-[#f2f0e9] px-3 py-1 text-xs">{request.status === 'pending' ? 'Chờ xử lý' : request.status === 'approved' ? 'Đã chấp nhận' : 'Đã từ chối'}</span></div>
      <p className="mt-4 whitespace-pre-wrap text-sm">{request.reason}</p>
      {request.attachments.length > 0 && <div className="mt-4"><p className="mb-2 text-xs font-medium text-neutral-500">Ảnh / video khách gửi</p><div className="flex flex-wrap gap-3">{request.attachments.map((attachment) => attachment.media_type.startsWith('video/') ? <video key={attachment.id} src={attachment.url} controls preload="metadata" className="max-h-56 max-w-full rounded-lg border" aria-label={attachment.name} /> : <a key={attachment.id} href={attachment.url} target="_blank" rel="noreferrer" title={attachment.name}><img src={attachment.url} alt={attachment.name} className="h-28 w-28 rounded-lg border object-cover" /></a>)}</div></div>}
      {request.admin_note && <p className="mt-2 text-sm text-neutral-500">Phản hồi: {request.admin_note}</p>}
      {request.status === 'pending' && <form action={resolve} className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-[1fr_auto_auto]">
        <input type="hidden" name="requestId" value={request.id} />
        <input name="adminNote" maxLength={1000} placeholder="Ghi chú phản hồi cho khách (khuyến nghị)" className="h-10 border px-3 text-sm sm:col-span-3" />
        {request.request_type === 'return' && <p className="text-xs text-amber-700 sm:col-span-3">Chấp nhận yêu cầu đổi trả chưa tự động hoàn tiền; cửa hàng cần liên hệ khách và xử lý hoàn tiền riêng.</p>}
        {request.request_type === 'cancel' && request.payment_status === 'paid' && <p className="text-xs text-amber-700 sm:col-span-3">Đơn đã thanh toán. Nếu chấp nhận hủy, cần xử lý hoàn tiền riêng.</p>}
        <button name="decision" value="approved" disabled={pending} className="h-10 bg-[#4b5735] px-4 text-sm text-white disabled:opacity-50">{pending ? 'Đang lưu...' : 'Chấp nhận'}</button>
        <button name="decision" value="rejected" disabled={pending} className="h-10 border px-4 text-sm disabled:opacity-50">Từ chối</button>
      </form>}
    </article>)}{requests.length === 0 && <p className="rounded-xl border bg-white p-8 text-center text-sm text-neutral-500">Chưa có yêu cầu nào.</p>}</div>
  </>
}
