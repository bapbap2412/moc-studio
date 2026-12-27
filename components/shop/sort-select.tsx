'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { StyledSelect } from '@/components/ui/styled-select'

export function SortSelect() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  function onChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('page')
    if (event.target.value) params.set('sort', event.target.value)
    else params.delete('sort')
    router.push(`${pathname}?${params.toString()}`, { scroll: false })
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <label htmlFor="sort" className="text-muted-foreground">Sắp xếp</label>
      <StyledSelect
        id="sort"
        value={searchParams.get('sort') ?? ''}
        onChange={onChange}
        className="h-11 min-w-44 rounded-xl border border-border bg-card px-4 text-sm shadow-sm transition hover:border-primary/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/10"
      >
        <option value="">Nổi bật</option>
        <option value="newest">Mới nhất</option>
        <option value="price-asc">Giá: thấp đến cao</option>
        <option value="price-desc">Giá: cao đến thấp</option>
      </StyledSelect>
    </div>
  )
}
