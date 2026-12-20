import type { Metadata } from 'next'
import Link from 'next/link'
import { CheckoutForm } from '@/components/checkout/checkout-form'
import { isVnpayConfigured } from '@/lib/vnpay'
import { isSePayConfigured } from '@/lib/payment/sepay'
import { getStoreSettings } from '@/lib/store-settings'
import { getSession } from '@/lib/session'
import pool from '@/lib/db'
import type { RowDataPacket } from 'mysql2/promise'

export const metadata: Metadata = { title: 'Thanh toán' }
export const dynamic = 'force-dynamic'

export default async function CheckoutPage() {
  const settings = await getStoreSettings()
  const session = await getSession()
  let savedAddresses: { id: string; recipient_name: string; phone: string; province: string; ward: string; street: string }[] = []
  if (session?.role === 'customer') {
    const [rows] = await pool.execute<(RowDataPacket & { id: string; recipient_name: string; phone: string; province: string; ward: string; street: string })[]>(
      `SELECT id, recipient_name, phone, province, ward, street
       FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id`,
      [session.userId],
    )
    savedAddresses = rows.map((address) => ({ ...address, id: String(address.id) }))
  }
  const paymentDetails = {
    bankName: process.env.BANK_NAME ?? '',
    bankAccount: process.env.BANK_ACCOUNT_NO ?? '',
    bankAccountName: process.env.BANK_ACCOUNT_NAME ?? '',
    vnpayEnabled: isVnpayConfigured(),
    sepayEnabled: isSePayConfigured(),
  }

  return (
    <main className="min-h-[70vh] bg-background">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-12">
        <nav aria-label="Đường dẫn" className="text-xs text-muted-foreground">
          <Link href="/" className="transition hover:text-foreground">Trang chủ</Link>
          <span className="mx-2" aria-hidden="true">/</span>
          <span className="text-foreground">Thanh toán</span>
        </nav>
        <header className="mt-6 border-b border-border pb-6 sm:mt-8 sm:pb-8">
          <p className="text-xs font-medium uppercase tracking-[.18em] text-muted-foreground">MỘC Studio · Hoàn tất đơn hàng</p>
          <h1 className="mt-2 font-serif text-4xl text-foreground sm:text-5xl">Thanh toán</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Kiểm tra thông tin giao hàng và chọn phương thức thanh toán phù hợp.</p>
        </header>
        <CheckoutForm paymentDetails={paymentDetails} savedAddresses={savedAddresses} shippingFee={settings.shippingFee} freeShippingThreshold={settings.freeShippingThreshold} hotline={settings.hotline} />
      </div>
    </main>
  )
}
