'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowRight, CheckCircle2, Clock3, RefreshCw } from 'lucide-react'

type PaymentState = 'checking' | 'paid' | 'pending' | 'cancelled' | 'failed'

export function SePayResultCard({ orderCode, result }: { orderCode: string; result?: string }) {
  const [state, setState] = useState<PaymentState>(result === 'cancel' ? 'cancelled' : result === 'error' ? 'failed' : 'checking')
  const [checking, setChecking] = useState(false)
  const [orderId, setOrderId] = useState('')

  async function checkPayment() {
    if (!orderCode) {
      setState('failed')
      return
    }
    setChecking(true)
    try {
      const response = await fetch(`/api/payments/sepay/status?order=${encodeURIComponent(orderCode)}`, { cache: 'no-store' })
      const body = await response.json() as { ok?: boolean; orderId?: string; paymentStatus?: string }
      if (response.ok && body.ok) {
        if (body.orderId) setOrderId(body.orderId)
        if (body.paymentStatus === 'paid') setState('paid')
        else setState((current) => current === 'cancelled' || current === 'failed' ? current : 'pending')
      }
      else setState((current) => current === 'cancelled' || current === 'failed' ? current : 'pending')
    } catch {
      setState((current) => current === 'cancelled' || current === 'failed' ? current : 'pending')
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (state !== 'checking') return
    let attempts = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false
    const poll = async () => {
      try {
        const response = await fetch(`/api/payments/sepay/status?order=${encodeURIComponent(orderCode)}`, { cache: 'no-store' })
        const body = await response.json() as { ok?: boolean; orderId?: string; paymentStatus?: string }
        if (response.ok && body.ok) {
          if (!cancelled && body.orderId) setOrderId(body.orderId)
          if (body.paymentStatus === 'paid') {
            if (!cancelled) setState('paid')
            return
          }
        }
      } catch {
        // Keep checking briefly; manual refresh remains available afterward.
      }
      attempts += 1
      if (attempts < 15 && !cancelled) timer = setTimeout(poll, 2000)
      else if (!cancelled) setState('pending')
    }
    void poll()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [orderCode, state])

  const isPaid = state === 'paid'
  const isPending = state === 'checking' || state === 'pending'
  const title = isPaid
    ? 'Thanh toán thành công'
    : state === 'cancelled'
      ? 'Bạn đã hủy thanh toán'
      : state === 'failed'
        ? 'Thanh toán chưa hoàn tất'
        : state === 'checking'
          ? 'Đang xác nhận thanh toán'
          : 'Đang chờ xác nhận thanh toán'
  const description = isPaid
    ? 'SePay đã xác nhận giao dịch. Đơn hàng của bạn đã được cập nhật và cửa hàng sẽ sớm chuẩn bị đơn.'
    : state === 'cancelled'
      ? 'Giao dịch đã được hủy. Đơn hàng vẫn còn trong tài khoản để bạn thử thanh toán lại.'
      : state === 'failed'
        ? 'Giao dịch chưa hoàn tất. Bạn có thể xem đơn hàng và thử thanh toán lại.'
        : state === 'checking'
          ? 'Chúng tôi đang đợi thông báo xác nhận từ SePay. Trạng thái sẽ tự cập nhật khi máy chủ nhận được thông báo.'
          : 'SePay chưa gửi xác nhận về website. Bạn có thể kiểm tra lại sau ít phút hoặc xem trạng thái đơn hàng.'

  return (
    <main className="mx-auto flex min-h-[62vh] w-full max-w-3xl items-center px-4 py-12 sm:py-16">
      <section className="w-full overflow-hidden rounded-3xl border border-border bg-card shadow-[0_24px_70px_-42px_rgba(45,39,28,.42)]">
        <div className="h-1.5 bg-primary" />
        <div className="px-6 py-9 sm:px-10 sm:py-12">
          <div className={`flex h-14 w-14 items-center justify-center rounded-full ${isPaid ? 'bg-emerald-100 text-emerald-700' : state === 'failed' || state === 'cancelled' ? 'bg-amber-100 text-amber-800' : 'bg-secondary text-primary'}`}>
            {isPaid ? <CheckCircle2 className="h-7 w-7" /> : state === 'failed' || state === 'cancelled' ? <AlertCircle className="h-7 w-7" /> : <Clock3 className="h-7 w-7" />}
          </div>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[.2em] text-muted-foreground">MỘC STUDIO · SEPAY</p>
          <h1 className="mt-2 font-serif text-3xl text-foreground sm:text-4xl">{title}</h1>
          <p aria-live="polite" className="mt-4 max-w-xl leading-7 text-muted-foreground">{description}</p>

          <div className="mt-7 rounded-2xl bg-secondary/70 p-4 sm:p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Mã đơn hàng</p>
            <p className="mt-1 font-medium text-foreground">{orderCode || 'Không tìm thấy mã đơn'}</p>
            <p className="mt-2 text-sm text-muted-foreground">Trạng thái thanh toán: <span className={isPaid ? 'font-semibold text-emerald-700' : 'font-medium text-amber-700'}>{isPaid ? 'Đã thanh toán' : 'Đang chờ xác nhận'}</span></p>
          </div>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href={orderId ? `/tai-khoan/don-hang/${encodeURIComponent(orderId)}` : '/tai-khoan/don-hang'} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:opacity-90">
              Xem chi tiết đơn hàng <ArrowRight className="h-4 w-4" />
            </Link>
            {!isPaid && <button type="button" disabled={checking} onClick={() => void checkPayment()} className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-border px-6 text-sm font-medium transition hover:bg-secondary disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} /> Kiểm tra lại
            </button>}
          </div>
          {isPending && <p className="mt-5 text-xs text-muted-foreground">Trang đã tự kiểm tra trạng thái trong khoảng 30 giây. Nếu vẫn đang chờ, bạn có thể quay lại xem đơn hàng sau.</p>}
        </div>
      </section>
    </main>
  )
}
