'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'

export type CartItem = {
  variantId: string
  productSlug: string
  name: string
  imageUrl: string
  colorName: string
  sizeName: string
  unitPrice: number
  quantity: number
  maxQuantity: number
}

type CartContextValue = {
  items: CartItem[]
  count: number
  subtotal: number
  addItem: (item: CartItem) => void
  updateQuantity: (variantId: string, quantity: number) => void
  removeItem: (variantId: string) => void
  clear: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

const MAX_PER_ITEM = 20

export function CartProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [items, setItems] = useState<CartItem[]>([])
  const [syncReady, setSyncReady] = useState(false)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const hydrated = useRef(false)

  useEffect(() => {
    let active = true
    let localItems: CartItem[] = []
    try {
      const raw = localStorage.getItem('moc_studio_cart')
      const parsed: unknown = raw ? JSON.parse(raw) : []
      if (Array.isArray(parsed)) {
        localItems = parsed.filter((item): item is CartItem =>
          Boolean(item) && typeof item.variantId === 'string' && Number.isInteger(item.quantity) && item.quantity > 0,
        ).slice(0, 30)
      }
    } catch {
      localStorage.removeItem('moc_studio_cart')
    }
    if (!hydrated.current) {
      setItems(localItems)
      hydrated.current = true
    }

    void fetch('/api/cart', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return
        const result = await response.json() as { authenticated?: boolean; items?: CartItem[] }
        if (!active || !result.authenticated || !Array.isArray(result.items)) return
        const saved = await fetch('/api/cart', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ merge: true, items: localItems.map(({ variantId, quantity }) => ({ variantId, quantity })) }),
        })
        if (!active || !saved.ok) return
        const merged = await saved.json() as { items?: CartItem[] }
        if (Array.isArray(merged.items)) setItems(merged.items)
      })
      .catch(() => undefined)
      .finally(() => { if (active) setSyncReady(true) })

    return () => { active = false }
  }, [pathname])

  useEffect(() => {
    if (!syncReady) return
    localStorage.setItem('moc_studio_cart', JSON.stringify(items))
    const timer = window.setTimeout(() => {
      const body = JSON.stringify({ items: items.map(({ variantId, quantity }) => ({ variantId, quantity })) })
      saveQueue.current = saveQueue.current.catch(() => undefined).then(async () => {
        await fetch('/api/cart', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }).then(() => undefined)
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [items, syncReady])

  const addItem = useCallback((item: CartItem) => {
    setItems((prev) => {
      const limit = Math.min(item.maxQuantity, MAX_PER_ITEM)
      const existing = prev.find((i) => i.variantId === item.variantId)
      if (existing) {
        return prev.map((i) =>
          i.variantId === item.variantId ? { ...i, quantity: Math.min(i.quantity + item.quantity, limit) } : i,
        )
      }
      return [...prev, { ...item, quantity: Math.min(item.quantity, limit) }]
    })
  }, [])

  const updateQuantity = useCallback((variantId: string, quantity: number) => {
    setItems((prev) =>
      prev.map((i) =>
        i.variantId === variantId
          ? { ...i, quantity: Math.max(1, Math.min(quantity, i.maxQuantity, MAX_PER_ITEM)) }
          : i,
      ),
    )
  }, [])

  const removeItem = useCallback((variantId: string) => {
    setItems((prev) => prev.filter((i) => i.variantId !== variantId))
  }, [])

  const clear = useCallback(() => setItems([]), [])

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: items.reduce((sum, i) => sum + i.quantity, 0),
      subtotal: items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0),
      addItem,
      updateQuantity,
      removeItem,
      clear,
    }),
    [items, addItem, updateQuantity, removeItem, clear],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
