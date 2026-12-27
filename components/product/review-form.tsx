'use client'

import { useState, useTransition } from 'react'
import { Star } from 'lucide-react'

export function ReviewForm({ productId, slug }: { productId: string; slug: string }) {
  const [rating, setRating] = useState(5)
  const [message, setMessage] = useState('')
  const [pending, startTransition] = useTransition()

  function submit(formData: FormData) {
    const comment = String(formData.get('comment') ?? '')
    startTransition(async () => {
      const response = await fetch(`/api/san-pham/${productId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, rating, comment }),
      })
      const result = await response.json() as { ok: boolean; message: string }
      setMessage(result.message)
      if (result.ok) {
        (document.getElementById(`review-${productId}`) as HTMLFormElement | null)?.reset()
        setRating(5)
      }
    })
  }

  return (
    <form id={`review-${productId}`} action={submit} className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-serif text-xl">Chia sẻ trải nghiệm của bạn</p>
          <p className="mt-1 text-sm text-muted-foreground">Đánh giá sau khi nhận hàng</p>
        </div>
        <span className="text-xs text-muted-foreground">Đánh giá của bạn giúp khách hàng khác chọn dễ hơn</span>
      </div>
      <div className="mt-5">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Mức độ hài lòng</p>
        <div className="mt-2 flex gap-1" role="group" aria-label="Chọn số sao">
          {[1, 2, 3, 4, 5].map((value) => <button className="rounded-md p-1 transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" key={value} type="button" aria-label={`${value} sao`} aria-pressed={rating === value} onClick={() => setRating(value)}><Star className={`size-6 ${value <= rating ? 'fill-accent text-accent' : 'text-muted-foreground/40'}`} /></button>)}
          <span className="ml-2 self-center text-sm text-muted-foreground">{rating}/5</span>
        </div>
      </div>
      <label htmlFor={`review-comment-${productId}`} className="mt-4 block text-sm font-medium">Nhận xét <span className="font-normal text-muted-foreground">(không bắt buộc)</span></label>
      <textarea id={`review-comment-${productId}`} name="comment" rows={4} maxLength={1000} placeholder="Chất liệu, kích cỡ hoặc trải nghiệm khi sử dụng…" className="mt-2 w-full resize-y rounded-xl border border-input bg-background px-4 py-3 text-sm leading-6 outline-none transition placeholder:text-muted-foreground/60 focus:border-accent focus:ring-2 focus:ring-accent/15" />
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button disabled={pending} className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-7 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-wait disabled:opacity-50">{pending ? 'Đang gửi...' : 'Gửi đánh giá'}</button>
        {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      </div>
    </form>
  )
}
