'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ChevronDown, ChevronRight, LayoutGrid, X } from 'lucide-react'
import { PRODUCT_TYPES, type Category, type Color, type Size } from '@/lib/data'
import { cn } from '@/lib/utils'

const priceOptions = [
  { value: '', label: 'Tất cả mức giá' },
  { value: '500000', label: 'Dưới 500.000₫' },
  { value: '1000000', label: 'Dưới 1.000.000₫' },
  { value: '1500000', label: 'Dưới 1.500.000₫' },
]

function FilterSection({ title, activeCount = 0, children }: { title: string; activeCount?: number; children: React.ReactNode }) {
  return (
    <details className="group overflow-hidden rounded-xl border border-border/80 bg-card/65 px-3.5 shadow-[0_4px_18px_-16px_rgba(45,39,28,.35)] transition-colors open:bg-card sm:px-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 text-[11px] font-semibold tracking-[.15em] text-foreground uppercase transition-colors hover:text-primary marker:hidden [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-2.5">
          {title}
          {activeCount > 0 && <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] tracking-normal text-primary ring-1 ring-primary/15">{activeCount}</span>}
        </span>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors group-hover:bg-secondary group-open:text-primary">
          <ChevronDown aria-hidden="true" className="size-4 transition-transform duration-200 group-open:rotate-180" />
        </span>
      </summary>
      <div className="max-h-60 overflow-y-auto pb-3 pr-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">{children}</div>
    </details>
  )
}

export function ShopFilters({ categories, colors, sizes }: { categories: Category[]; colors: Color[]; sizes: Size[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const activeCategory = searchParams.get('category') ?? ''
  const activeType = searchParams.get('type') ?? ''
  const activeSizes = searchParams.get('sizes')?.split(',').filter(Boolean) ?? []
  const activeColors = searchParams.get('colors')?.split(',').filter(Boolean) ?? []
  const activePrice = searchParams.get('maxPrice') ?? ''

  function update(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('page')
    if (value) params.set(key, value)
    else params.delete(key)
    router.push(`${pathname}?${params.toString()}`, { scroll: false })
  }

  function toggle(key: string, list: string[], value: string) {
    const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
    update(key, next.join(','))
  }

  const hasFilters = activeCategory || activeType || activeSizes.length || activeColors.length || activePrice || searchParams.has('coupon')

  return (
    <aside aria-label="Bộ lọc sản phẩm" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:sticky lg:top-28 lg:block lg:space-y-3">
      <fieldset className="rounded-2xl border border-border bg-card p-3.5 shadow-[0_8px_30px_-28px_rgba(45,39,28,.4)] sm:p-4 lg:p-5">
        <legend className="px-1 text-[11px] font-semibold uppercase tracking-[.17em] text-muted-foreground">Danh mục</legend>
        <ul className="mt-1 grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
          <li>
            <button
              type="button"
              onClick={() => update('category', '')}
              aria-pressed={!activeCategory}
              className={cn(
                'group flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-all',
                !activeCategory ? 'border-primary bg-primary font-medium text-primary-foreground shadow-sm' : 'border-transparent text-muted-foreground hover:border-border hover:bg-secondary/70 hover:text-foreground',
              )}
            >
              <span className="flex items-center gap-2"><LayoutGrid size={15} aria-hidden="true" />Tất cả</span>
              <ChevronRight size={15} className={cn('shrink-0 transition-transform', !activeCategory ? 'opacity-90' : 'opacity-0 group-hover:opacity-60')} aria-hidden="true" />
            </button>
          </li>
          {categories.map((c) => {
            const active = activeCategory === c.slug
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => update('category', c.slug)}
                  aria-pressed={active}
                  className={cn(
                    'group flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-all',
                    active ? 'border-primary bg-primary font-medium text-primary-foreground shadow-sm' : 'border-transparent text-muted-foreground hover:border-border hover:bg-secondary/70 hover:text-foreground',
                  )}
                >
                  <span className="min-w-0 truncate">{c.name}</span>
                  <ChevronRight size={15} className={cn('shrink-0 transition-transform', active ? 'translate-x-0.5 opacity-90' : 'opacity-0 group-hover:opacity-60')} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      </fieldset>

      <FilterSection title="Loại sản phẩm" activeCount={activeType ? 1 : 0}>
        <div className="flex flex-wrap gap-2">
          {Object.entries(PRODUCT_TYPES).map(([value, label]) => {
            const active = activeType === value
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => update('type', active ? '' : value)}
                className={cn(
                  'h-9 rounded-full border px-3.5 text-xs transition-colors',
                  active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary',
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
      </FilterSection>

      <FilterSection title="Kích cỡ" activeCount={activeSizes.length}>
        <div className="flex flex-wrap gap-2">
          {sizes.map((s) => {
            const active = activeSizes.includes(s.name)
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggle('sizes', activeSizes, s.name)}
                className={cn(
                  'h-9 min-w-10 rounded-full border px-3 text-xs transition-colors',
                  active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary',
                )}
              >
                {s.name}
              </button>
            )
          })}
        </div>
      </FilterSection>

      <FilterSection title="Màu sắc" activeCount={activeColors.length}>
        <div className="flex flex-wrap gap-2.5">
          {colors.map((c) => {
            const active = activeColors.includes(c.name)
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                aria-label={c.name}
                title={c.name}
                onClick={() => toggle('colors', activeColors, c.name)}
                className={cn(
                  'size-8 rounded-full border border-foreground/15 ring-offset-2 ring-offset-background transition',
                  active && 'ring-2 ring-foreground',
                )}
                style={{ backgroundColor: c.hexCode }}
              />
            )
          })}
        </div>
      </FilterSection>

      <FilterSection title="Mức giá" activeCount={activePrice ? 1 : 0}>
        <div className="flex flex-col gap-2.5">
          {priceOptions.map((opt) => (
            <label key={opt.value} className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="radio"
                name="maxPrice"
                value={opt.value}
                checked={activePrice === opt.value}
                onChange={() => update('maxPrice', opt.value)}
                className="size-4 accent-[var(--foreground)]"
              />
              {opt.label}
            </label>
          ))}
        </div>
      </FilterSection>

      {hasFilters ? (
        <button
          type="button"
          onClick={() => router.push(pathname, { scroll: false })}
          className="inline-flex min-h-10 w-fit items-center justify-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground shadow-sm transition-colors hover:border-primary/50 hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/10"
        >
          <X aria-hidden="true" className="size-4 text-muted-foreground" />
          Xóa bộ lọc
        </button>
      ) : null}
    </aside>
  )
}
