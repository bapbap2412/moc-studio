'use client'

import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import { getWishlistStatus, toggleWishlist } from '@/app/wishlist/actions'

export function WishlistButton({ productId, compact = false }: { productId: string; compact?: boolean }) {
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let active = true
    getWishlistStatus(productId).then((value) => { if (active) setSaved(value) }).catch(() => {})
    return () => { active = false }
  }, [productId])

  async function toggle() {
    if (busy) return
    setBusy(true)
    setMessage('')
    setErrorMessage('')
    try {
      const sessionResponse = await fetch('/api/auth/me', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      const session = await sessionResponse.json() as {
        authenticated?: boolean
        user?: { role?: 'customer' | 'admin' } | null
      }

      if (!session.authenticated || !session.user) {
        const returnTo = `${window.location.pathname}${window.location.search}`
        window.location.assign(`/dang-nhap?returnTo=${encodeURIComponent(returnTo)}`)
        return
      }
      if (session.user.role !== 'customer') {
        setErrorMessage('Tài khoản quản trị không thể lưu danh sách yêu thích.')
        setMessage('Tài khoản quản trị không thể lưu danh sách yêu thích.')
        return
      }

      const response = await fetch('/api/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      })
      const result = await response.json() as Awaited<ReturnType<typeof toggleWishlist>>
      if (!result.ok) {
        if (response.status === 401 || result.requiresLogin) {
          const returnTo = `${window.location.pathname}${window.location.search}`
          window.location.assign(`/dang-nhap?returnTo=${encodeURIComponent(returnTo)}`)
          return
        }
        setErrorMessage(result.message)
        setMessage(result.message)
        return
      }
      setSaved(result.saved)
      setMessage(result.saved ? 'Đã lưu vào danh sách yêu thích.' : 'Đã bỏ khỏi danh sách yêu thích.')
    } catch {
      setErrorMessage('Không thể cập nhật danh sách yêu thích.')
      setMessage('Không thể cập nhật danh sách yêu thích.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={compact ? 'relative inline-flex' : 'flex flex-col gap-1'}>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={saved}
        aria-label={saved ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
        title={errorMessage || message || (saved ? 'Bỏ yêu thích' : 'Thêm vào yêu thích')}
        className={compact ? 'flex size-10 items-center justify-center rounded-full bg-background/90 shadow-sm hover:bg-background disabled:opacity-50' : 'inline-flex h-11 items-center justify-center gap-2 border border-border px-4 text-sm hover:bg-muted disabled:opacity-50'}
      >
        <Heart className="size-4" fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        {!compact && <span>{saved ? 'Đã yêu thích' : 'Yêu thích'}</span>}
        <span className="sr-only" aria-live="polite">{message}</span>
      </button>
      {errorMessage && (
        <p className={compact ? 'pointer-events-none absolute top-full right-0 z-20 mt-1 w-44 rounded border border-border bg-background px-2 py-1 text-[11px] text-destructive shadow-md' : 'text-xs text-destructive'}>
          {errorMessage}
        </p>
      )}
    </div>
  )
}
