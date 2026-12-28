'use client'

import { useState, useTransition } from 'react'
import { Check, X } from 'lucide-react'
import { resolveCustomerOrderRequest } from '@/app/admin/yeu-cau-don-hang/actions'
import { ORDER_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES } from '@/lib/admin-types'
import { formatPrice } from '@/lib/format'

type RequestRow = {
  id: number; request_type: string; reason: string; status: string; admin_note: string | null; created_at: string;
  code: string; order_status: string; payment_status: string; payment_method: string; order_created_at: string;
  recipient_name: string; phone: string; account_phone: string | null; email: string; shipping_address: string;
  note: string | null; subtotal: number; shipping_fee: number; discount_amount: number; total: number;
  items: { product_name: string; color_name: string; size_name: string; unit_price: number; quantity: number }[];
  attachments: { id: string; name: string; media_type: string; url: string }[];
}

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
    <div className="space-y-4">{requests.map((request) => <article key={request.id} className="rounded-xl border border-[#e5e0d5] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap justify-between gap-3"><div><p className="font-medium">{request.request_type === 'cancel' ? 'Yêu cầu hủy' : 'Yêu cầu đổi / trả'} · Đơn {request.code}</p><p className="mt-1 text-sm text-neutral-500">Gửi lúc {request.created_at} · Đặt hàng {request.order_created_at}</p></div><span className="h-fit rounded-full bg-[#f2f0e9] px-3 py-1 text-xs">{request.status === 'pending' ? 'Chờ xử lý' : request.status === 'approved' ? 'Đã chấp nhận' : 'Đã từ chối'}</span></div>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <section className="rounded-lg border border-[#eeeae2] bg-[#faf9f6] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Liên hệ khách hàng</h3>
          <p className="mt-2 font-medium">{request.recipient_name}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <a href={`tel:${request.phone}`} className="font-medium text-[#4b5735] underline underline-offset-2">{request.phone}</a>
            <a href={`mailto:${request.email}`} className="text-neutral-600 underline underline-offset-2">{request.email}</a>
          </div>
          {request.account_phone && request.account_phone !== request.phone && <p className="mt-1 text-xs text-neutral-500">SĐT tài khoản: {request.account_phone}</p>}
          <p className="mt-3 text-sm leading-5 text-neutral-600">Địa chỉ nhận hàng: {request.shipping_address}</p>
        </section>
        <section className="rounded-lg border border-[#eeeae2] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Thông tin đơn hàng</h3>
          <div className="mt-2 grid grid-cols-2 gap-y-1.5 text-sm">
            <span className="text-neutral-500">Trạng thái đơn</span><span>{ORDER_STATUSES[request.order_status]?.label ?? request.order_status}</span>
            <span className="text-neutral-500">Thanh toán</span><span>{PAYMENT_STATUSES[request.payment_status]?.label ?? request.payment_status} · {PAYMENT_METHODS[request.payment_method] ?? request.payment_method}</span>
            <span className="text-neutral-500">Tạm tính</span><span>{formatPrice(request.subtotal)}</span>
            <span className="text-neutral-500">Phí giao hàng</span><span>{formatPrice(request.shipping_fee)}</span>
            <span className="text-neutral-500">Giảm giá</span><span>{formatPrice(request.discount_amount)}</span>
            <span className="font-semibold">Tổng đơn</span><span className="font-semibold">{formatPrice(request.total)}</span>
          </div>
        </section>
      </div>
      <section className="mt-3 rounded-lg border border-[#eeeae2] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Sản phẩm trong đơn</h3>
        <ul className="mt-2 divide-y divide-[#eeeae2]">{request.items.map((item, index) => <li key={`${item.product_name}-${index}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm first:pt-0 last:pb-0"><span>{item.product_name} · {item.color_name} · {item.size_name} <span className="text-neutral-500">× {item.quantity}</span></span><span className="text-neutral-600">{formatPrice(item.unit_price * item.quantity)}</span></li>)}</ul>
      </section>
      {request.note && <p className="mt-3 text-sm text-neutral-600"><span className="font-medium">Ghi chú đặt hàng:</span> {request.note}</p>}
      <div className="mt-4 rounded-lg bg-[#faf9f6] p-4"><p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Lý do yêu cầu</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{request.reason}</p></div>
      {request.attachments.length > 0 && <div className="mt-4"><p className="mb-2 text-xs font-medium text-neutral-500">Ảnh / video khách gửi</p><div className="flex flex-wrap gap-3">{request.attachments.map((attachment) => attachment.media_type.startsWith('video/') ? <video key={attachment.id} src={attachment.url} controls preload="metadata" className="max-h-56 max-w-full rounded-lg border" aria-label={attachment.name} /> : <a key={attachment.id} href={attachment.url} target="_blank" rel="noreferrer" title={attachment.name}><img src={attachment.url} alt={attachment.name} className="h-28 w-28 rounded-lg border object-cover" /></a>)}</div></div>}
      {request.admin_note && <p className="mt-2 text-sm text-neutral-500">Phản hồi: {request.admin_note}</p>}
      {request.status === 'pending' && <form action={resolve} className="mt-4 grid gap-3 border-t border-[#eeeae2] pt-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <input type="hidden" name="requestId" value={request.id} />
        <input name="adminNote" maxLength={1000} placeholder="Ghi chú phản hồi cho khách (khuyến nghị)" className="h-10 rounded-xl border border-[#e2ded3] px-3 text-sm outline-none transition placeholder:text-neutral-400 focus:border-[#4b5735] focus:ring-2 focus:ring-[#4b5735]/10 sm:col-span-2" />
        {request.request_type === 'return' && <p className="text-xs text-amber-700 sm:col-span-2">Chấp nhận yêu cầu đổi trả chưa tự động hoàn tiền; cửa hàng cần liên hệ khách và xử lý hoàn tiền riêng.</p>}
        {request.request_type === 'cancel' && request.payment_status === 'paid' && <p className="text-xs text-amber-700 sm:col-span-2">Đơn đã thanh toán. Nếu chấp nhận hủy, cần xử lý hoàn tiền riêng.</p>}
        <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
          <button name="decision" value="rejected" disabled={pending} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-5 text-sm font-medium text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/20 disabled:cursor-not-allowed disabled:opacity-50">
            <X size={16} aria-hidden="true" />Từ chối
          </button>
          <button name="decision" value="approved" disabled={pending} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#4b5735] px-5 text-sm font-medium text-white shadow-sm transition hover:bg-[#3d482b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4b5735]/30 disabled:cursor-not-allowed disabled:opacity-50">
            <Check size={16} aria-hidden="true" />{pending ? 'Đang lưu...' : 'Chấp nhận'}
          </button>
        </div>
      </form>}
    </article>)}{requests.length === 0 && <p className="rounded-xl border bg-white p-8 text-center text-sm text-neutral-500">Chưa có yêu cầu nào.</p>}</div>
  </>
}
