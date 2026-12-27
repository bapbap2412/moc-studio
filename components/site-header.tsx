'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ChevronDown, Menu, Moon, Search, ShoppingBag, Sun, Truck, X } from 'lucide-react'
import { useCart } from '@/components/cart-provider'
import { HeaderAuth } from "@/components/auth/header-auth";
import { PRODUCT_TYPES } from '@/lib/product-types'

const navLinks = [
  { href: '/san-pham?category=nu', label: 'N\u1eef' },
  { href: '/san-pham?category=nam', label: 'Nam' },
  { href: '/san-pham?category=tre-em', label: 'Trẻ em' },
  { href: '/san-pham?category=phu-kien', label: 'Ph\u1ee5 ki\u1ec7n' },
  { href: '/san-pham?sort=newest', label: 'H\u00e0ng m\u1edbi' },
]

const brandLinks = [
  { href: '/thuong-hieu', label: 'Gi\u1edbi thi\u1ec7u v\u1ec1 M\u1ed8C' },
  { href: '/khuyen-mai', label: 'Ch\u01b0\u01a1ng tr\u00ecnh khuy\u1ebfn m\u00e3i' },
  { href: '/chinh-sach-khach-hang-than-thiet', label: 'Ch\u00ednh s\u00e1ch kh\u00e1ch h\u00e0ng th\u00e2n thi\u1ebft' },
]

const accessoryTypes = ['hat', 'bag', 'wallet', 'belt', 'socks', 'sandals', 'shoes', 'gloves'] as const
const accessoryLinks = accessoryTypes.map((type) => ({
  href: `/san-pham?category=phu-kien&type=${type}`,
  label: PRODUCT_TYPES[type],
}))

export function SiteHeader({ freeShippingThreshold, returnDays }: { freeShippingThreshold: number; returnDays: number }) {
  const { count } = useCart()
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const [brandMenuOpen, setBrandMenuOpen] = useState(false)
  const [accessoryMenuOpen, setAccessoryMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('moc-theme')
    const nextTheme = savedTheme === 'dark' ? 'dark' : 'light'
    setTheme(nextTheme)
    document.documentElement.classList.toggle('dark', nextTheme === 'dark')
  }, [])

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    setTheme(nextTheme)
    window.localStorage.setItem('moc-theme', nextTheme)
    document.documentElement.classList.toggle('dark', nextTheme === 'dark')
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    const q = query.trim()
    router.push(q ? `/san-pham?q=${encodeURIComponent(q)}` : '/san-pham')
    setSearchOpen(false)
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 shadow-[0_8px_24px_-22px_rgba(35,31,24,.5)] backdrop-blur-xl">
      <div className="flex min-h-8 items-center justify-center gap-2 bg-primary px-3 py-1.5 text-center text-[11px] font-medium tracking-wide text-primary-foreground sm:text-xs">
        <Truck size={14} className="hidden shrink-0 sm:block" aria-hidden="true" />
        <p>Miễn phí giao hàng cho đơn từ {new Intl.NumberFormat('vi-VN').format(freeShippingThreshold)}₫ <span className="mx-1 opacity-60">·</span> Đổi trả trong {returnDays} ngày</p>
      </div>
      <div className="mx-auto grid h-16 max-w-[1440px] grid-cols-[auto_1fr_auto] items-center gap-1 px-3 sm:h-[70px] sm:grid-cols-[1fr_auto_1fr] sm:gap-2 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-1 sm:gap-3 xl:gap-6">
          <button
            type="button"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-transparent transition hover:border-border hover:bg-card sm:size-10 xl:hidden"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <nav aria-label="Danh mục chính" className="hidden xl:block">
            <ul className="flex items-center gap-5 text-[13px] xl:gap-7 xl:text-sm">
              {navLinks.map((link) => link.href.includes('category=phu-kien') ? (
                <li
                  key={link.href}
                  className="relative"
                  onMouseEnter={() => setAccessoryMenuOpen(true)}
                  onMouseLeave={() => setAccessoryMenuOpen(false)}
                >
                  <Link href={link.href} className="group inline-flex items-center gap-1.5 whitespace-nowrap py-2 transition-colors hover:text-primary">
                    {link.label}
                    <ChevronDown size={13} className="transition-transform group-hover:rotate-180" />
                  </Link>
                  {accessoryMenuOpen && (
                  <div className="absolute left-0 top-full z-50 w-56 pt-3">
                    <div className="rounded-xl border border-border bg-card p-2 shadow-xl shadow-foreground/5">
                        {accessoryLinks.map((accessory) => (
                          <Link
                            key={accessory.href}
                            href={accessory.href}
                            onClick={() => setAccessoryMenuOpen(false)}
                            className="block rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-secondary"
                          >
                            {accessory.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </li>
              ) : (
                <li key={link.href}>
                  <Link href={link.href} className="whitespace-nowrap py-2 transition-colors hover:text-primary">
                    {link.label}
                  </Link>
                </li>
              ))}
              <li
                className="relative"
                onMouseEnter={() => setBrandMenuOpen(true)}
                onMouseLeave={() => setBrandMenuOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setBrandMenuOpen((open) => !open)}
                  aria-expanded={brandMenuOpen}
                  className="group inline-flex items-center gap-1.5 whitespace-nowrap py-2 transition-colors hover:text-primary"
                >
                  Thông tin thương hiệu
                  <ChevronDown size={13} className="transition-transform group-hover:rotate-180" />
                </button>
                {brandMenuOpen && (
                  <div className="absolute left-0 top-full z-50 w-72 pt-3">
                    <div className="rounded-xl border border-border bg-card p-2 shadow-xl shadow-foreground/5">
                      {brandLinks.map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={() => setBrandMenuOpen(false)}
                          className="block px-3 py-2.5 text-sm transition-colors hover:bg-muted"
                        >
                          {link.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </li>
            </ul>
          </nav>
        </div>

        <Link href="/" className="justify-self-center whitespace-nowrap rounded-lg px-1 font-serif text-[23px] tracking-[0.18em] transition-opacity hover:opacity-75 sm:px-2 sm:text-[27px] sm:tracking-[0.22em]" aria-label="MỘC Studio — Trang chủ">
          MỘC
        </Link>

        <div className="flex min-w-0 items-center justify-end gap-0 sm:gap-1">
          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-transparent transition hover:border-border hover:bg-card sm:size-10"
            aria-label="Tìm kiếm"
            aria-expanded={searchOpen}
          >
            <Search className="size-5" />
          </button>
          <HeaderAuth />
          <button
            type="button"
            onClick={toggleTheme}
            className="hidden size-10 shrink-0 items-center justify-center rounded-xl border border-transparent transition hover:border-border hover:bg-card sm:flex"
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
          >
            {theme === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </button>
          <Link
            href="/gio-hang"
            className="relative flex size-9 shrink-0 items-center justify-center rounded-xl border border-transparent transition hover:border-border hover:bg-card sm:size-10"
            aria-label={`Giỏ hàng, ${count} sản phẩm`}
          >
            <ShoppingBag className="size-5" />
            {count > 0 && (
              <span className="absolute right-0.5 top-0.5 flex size-[17px] items-center justify-center rounded-full bg-accent text-[10px] font-semibold text-accent-foreground ring-2 ring-background">
                {count}
              </span>
            )}
          </Link>
        </div>
      </div>

      {searchOpen && (
        <form onSubmit={handleSearch} className="border-t border-border/70 bg-secondary/35 px-4 py-4 md:px-8" role="search">
          <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-2xl border border-border bg-background px-3 py-2 shadow-sm transition focus-within:border-accent/60 focus-within:shadow-md focus-within:ring-4 focus-within:ring-accent/10 sm:gap-4 sm:px-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground/75 sm:size-10">
              <Search className="size-[18px]" aria-hidden="true" />
            </span>
            <label htmlFor="site-search" className="sr-only">
              Tìm kiếm sản phẩm
            </label>
            <input
              id="site-search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm áo sơ mi, đầm lụa, túi cói..."
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/75 sm:h-11 sm:text-[15px]"
            />
            <button type="submit" className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 sm:h-11 sm:px-6">
              Tìm kiếm
            </button>
          </div>
        </form>
      )}

      {menuOpen && (
        <nav aria-label="Menu di động" className="border-t border-border bg-background xl:hidden">
          <ul className="flex flex-col px-4 py-2">
            {navLinks.map((link) => link.href.includes('category=phu-kien') ? (
              <li key={link.href} className="border-b border-border py-3 last:border-0">
                <details>
                  <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-lg">
                    {link.label}
                    <ChevronDown size={17} />
                  </summary>
                  <ul className="mt-2 flex flex-col pl-3">
                    <li>
                      <Link href={link.href} onClick={() => setMenuOpen(false)} className="block py-2 text-sm text-muted-foreground">
                        Tất cả phụ kiện
                      </Link>
                    </li>
                    {accessoryLinks.map((accessory) => (
                      <li key={accessory.href}>
                        <Link href={accessory.href} onClick={() => setMenuOpen(false)} className="block py-2 text-sm text-muted-foreground">
                          {accessory.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ) : (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="block border-b border-border py-3 font-serif text-lg last:border-0"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="border-b border-border py-3 last:border-0">
              <details>
                <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-lg">
                  Thông tin thương hiệu
                  <ChevronDown size={17} />
                </summary>
                <ul className="mt-2 flex flex-col pl-3">
                  {brandLinks.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        onClick={() => setMenuOpen(false)}
                        className="block py-2 text-sm text-muted-foreground"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          </ul>
        </nav>
      )}
    </header>
  )
}
