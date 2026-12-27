'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { CheckCircle2, TicketPercent, X } from 'lucide-react'
import { useCart } from '@/components/cart-provider'
import { OrderSummary } from '@/components/cart/order-summary'
import { formatPrice } from '@/lib/format'
import { calculateOrderAmounts } from '@/lib/critical-rules'
import { cn } from '@/lib/utils'
import { previewCoupon } from '@/app/thanh-toan/actions'
import { StyledSelect } from '@/components/ui/styled-select'

const paymentMethods = [
  { value: 'cod', label: 'Thanh toán khi nhận hàng (COD)', note: 'Trả tiền mặt khi nhận hàng' },
  { value: 'bank_transfer', label: 'Chuyển khoản ngân hàng', note: 'Thông tin tài khoản sẽ được gửi qua email' },
  { value: 'ewallet', label: 'VNPay', note: 'Thanh toán qua cổng VNPay bằng thẻ, tài khoản ngân hàng hoặc QR' },
  { value: 'sepay', label: 'SePay (Sandbox)', note: 'Thanh toán qua cổng thanh toán SePay sandbox' },
]

const inputClass =
  'h-12 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/70 hover:border-foreground/30 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/10 disabled:cursor-not-allowed disabled:bg-secondary/40 disabled:opacity-70'

type Province = { code: number; name: string }
type Ward = { code: number; name: string }
type SavedAddress = { id: string; recipient_name: string; phone: string; province: string; ward: string; street: string }
type PaymentDetails = { bankName: string; bankAccount: string; bankAccountName: string; vnpayEnabled: boolean; sepayEnabled: boolean }

function Field({ id, label, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <input id={id} name={id} className={inputClass} {...props} />
    </div>
  )
}

export function CheckoutForm({ paymentDetails, savedAddresses, shippingFee, freeShippingThreshold, hotline }: { paymentDetails: PaymentDetails; savedAddresses: SavedAddress[]; shippingFee: number; freeShippingThreshold: number; hotline: string }) {
  const { items, subtotal, clear } = useCart()
  const [payment, setPayment] = useState('cod')
  const [orderCode, setOrderCode] = useState<string | null>(null)
  const [paymentError, setPaymentError] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [couponCode, setCouponCode] = useState('')
  const [couponDiscount, setCouponDiscount] = useState(0)
  const [couponMessage, setCouponMessage] = useState('')
  const [couponDetails, setCouponDetails] = useState<{ discountType: string; value: number; maxDiscount: number | null; productType: string | null; productLabel: string | null; firstOrderOnly: boolean } | null>(null)
  const [couponBusy, setCouponBusy] = useState(false)
  const [provinces, setProvinces] = useState<Province[]>([])
  const [provinceCode, setProvinceCode] = useState('')
  const [provinceName, setProvinceName] = useState('')
  const [wards, setWards] = useState<Ward[]>([])
  const [wardName, setWardName] = useState('')
  const [loadingProvinces, setLoadingProvinces] = useState(true)
  const [loadingWards, setLoadingWards] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const [recipientName, setRecipientName] = useState('')
  const [recipientPhone, setRecipientPhone] = useState('')
  const [street, setStreet] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    fetch('https://provinces.open-api.vn/api/v2/p/', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Không thể tải danh sách tỉnh thành.')
        return response.json() as Promise<Province[]>
      })
      .then(setProvinces)
      .catch((error: unknown) => {
        if (error instanceof Error && error.name !== 'AbortError') {
          setLocationError('Không tải được danh sách địa chỉ. Vui lòng tải lại trang để thử lại.')
        }
      })
      .finally(() => setLoadingProvinces(false))

    return () => controller.abort()
  }, [])

  useEffect(() => {
    const selectedProvince = provinces.find((province) => province.name === provinceName)
    const nextCode = selectedProvince ? String(selectedProvince.code) : ''
    if (nextCode !== provinceCode) setProvinceCode(nextCode)
  }, [provinces, provinceName, provinceCode])

  useEffect(() => {
    if (!provinceCode) {
      setWards([])
      setLoadingWards(false)
      return
    }

    const controller = new AbortController()
    setLoadingWards(true)
    setLocationError('')

    fetch(`https://provinces.open-api.vn/api/v2/p/${provinceCode}?depth=2`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Không thể tải danh sách phường xã.')
        return response.json() as Promise<{ wards?: Ward[] }>
      })
      .then((province) => setWards(province.wards ?? []))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name !== 'AbortError') {
          setWards([])
          setLocationError('Không tải được danh sách phường xã. Vui lòng chọn lại tỉnh thành.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingWards(false)
      })

    return () => controller.abort()
  }, [provinceCode])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (submitting) return
    const invalidField = e.currentTarget.querySelector<HTMLElement>(':invalid')
    if (invalidField) {
      const validity = (invalidField as HTMLInputElement).validity
      setSubmitError(validity.valueMissing
        ? 'Bạn còn thiếu thông tin bắt buộc. Vui lòng kiểm tra và điền đầy đủ thông tin giao hàng.'
        : 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại số điện thoại và các mục đã nhập.')
      invalidField.focus()
      return
    }
    setSubmitting(true)
    setSubmitError('')

    const formData = new FormData(e.currentTarget)
    formData.set('items', JSON.stringify(items.map(({ variantId, quantity }) => ({ variantId, quantity }))))
    formData.set('couponCode', couponCode)

    try {
      const response = await fetch('/api/checkout', { method: 'POST', body: formData })
      const result = await response.json() as { ok: boolean; code?: string; message?: string; paymentUrl?: string; paymentError?: boolean; sepay?: { checkoutUrl: string; fields: Record<string, string | number> } }
      if (!result.ok) {
        setSubmitError(result.message ?? 'Không thể đặt hàng. Vui lòng thử lại.')
        return
      }
      if (result.paymentUrl) {
        clear()
        window.location.assign(result.paymentUrl)
        return
      }
      if (result.sepay) {
        clear()
        const form = document.createElement('form')
        form.method = 'POST'
        form.action = result.sepay.checkoutUrl
        for (const [name, value] of Object.entries(result.sepay.fields)) {
          const input = document.createElement('input')
          input.type = 'hidden'
          input.name = name
          input.value = String(value)
          form.appendChild(input)
        }
        document.body.appendChild(form)
        form.submit()
        return
      }
      setOrderCode(result.code ?? null)
      setPaymentError(Boolean(result.paymentError))
      clear()
    } catch {
      setSubmitError('Không thể kết nối máy chủ để đặt hàng. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  async function applyCoupon() {
    if (couponBusy) return
    setCouponBusy(true)
    setCouponMessage('')
    try {
      const result = await previewCoupon(couponInput, items.map(({ variantId, quantity }) => ({ variantId, quantity })))
      if (!result.ok) {
        setCouponCode('')
        setCouponDiscount(0)
        setCouponDetails(null)
        setCouponMessage(result.message)
      } else {
        setCouponCode(result.code)
        setCouponDiscount(result.discount)
        setCouponDetails({ discountType: result.discountType, value: result.value, maxDiscount: result.maxDiscount, productType: result.productType, productLabel: result.productLabel, firstOrderOnly: result.firstOrderOnly })
        setCouponMessage(`Đã áp dụng ${result.code}: giảm ${formatPrice(result.discount)}.`)
      }
    } catch {
      setCouponMessage('Không thể kiểm tra mã lúc này. Vui lòng thử lại.')
    } finally {
      setCouponBusy(false)
    }
  }

  if (orderCode) {
    const hasPaymentDetails = Boolean(paymentDetails.bankName && paymentDetails.bankAccount && paymentDetails.bankAccountName)
    return (
      <div className="mt-10 flex flex-col items-center gap-4 bg-secondary px-6 py-20 text-center">
        <CheckCircle2 className="size-10 text-accent" aria-hidden="true" />
        <p className="font-serif text-3xl">Cảm ơn bạn đã đặt hàng!</p>
        <p className="text-sm text-muted-foreground">
          Mã đơn hàng của bạn là <span className="font-medium text-foreground">{orderCode}</span>. Chúng tôi sẽ liên hệ để xác
          nhận trong thời gian sớm nhất.
        </p>
        <p className="text-sm text-muted-foreground">Trạng thái đơn: Đang xử lý · Thanh toán: Chưa thanh toán</p>
        {(payment === 'ewallet' || payment === 'sepay') && paymentError && (
          <div role="alert" className="max-w-lg border border-amber-300 bg-background p-5 text-sm">
            {payment === 'ewallet' ? 'VNPay' : 'SePay'} chưa trả về liên kết thanh toán. Đơn {orderCode} đã được tạo và đang chờ thanh toán; vui lòng liên hệ hotline {hotline} để được hỗ trợ.
          </div>
        )}
        {payment === 'bank_transfer' && (
          <div className="max-w-lg border border-border bg-background p-5 text-left text-sm">
            <p className="font-medium">Hướng dẫn chuyển khoản</p>
            {hasPaymentDetails ? (
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                <dt className="text-muted-foreground">Ngân hàng</dt><dd>{paymentDetails.bankName}</dd>
                <dt className="text-muted-foreground">Số tài khoản</dt><dd>{paymentDetails.bankAccount}</dd>
                <dt className="text-muted-foreground">Chủ tài khoản</dt><dd>{paymentDetails.bankAccountName}</dd>
                <dt className="text-muted-foreground">Nội dung</dt><dd className="font-semibold">{orderCode}</dd>
                <dt className="text-muted-foreground">Số tiền</dt><dd className="font-semibold">{formatPrice(calculateOrderAmounts(subtotal, couponDiscount, shippingFee, freeShippingThreshold).total)}</dd>
              </dl>
            ) : (
              <p className="mt-2 text-muted-foreground">Cửa hàng chưa cấu hình thông tin nhận tiền. Vui lòng liên hệ hotline {hotline} và cung cấp mã đơn {orderCode}; đơn hàng vẫn đang chờ thanh toán.</p>
            )}
            <p className="mt-3 text-xs text-muted-foreground">Đơn chỉ được xác nhận thanh toán sau khi cửa hàng đối soát giao dịch.</p>
          </div>
        )}
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Link href="/tai-khoan" className="inline-flex h-12 items-center border border-border px-7 text-sm font-medium hover:bg-background">
            Theo dõi đơn hàng
          </Link>
          <Link href="/san-pham" className="inline-flex h-12 items-center bg-primary px-7 text-sm font-medium text-primary-foreground hover:bg-primary/85">
            Tiếp tục mua sắm
          </Link>
        </div>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center gap-4 border border-dashed border-border py-24 text-center">
        <p className="font-serif text-2xl">Chưa có sản phẩm để thanh toán</p>
        <Link href="/san-pham" className="text-sm underline underline-offset-4">
          Quay lại cửa hàng
        </Link>
      </div>
    )
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_390px] xl:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        <fieldset className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-[0_10px_36px_-30px_rgba(45,39,28,.35)] sm:grid-cols-2 sm:p-7">
          <legend className="px-1 font-serif text-2xl text-foreground">Thông tin giao hàng</legend>
          {savedAddresses.length > 0 && <div className="flex flex-col gap-1.5 sm:col-span-2"><label htmlFor="savedAddress" className="text-sm font-medium text-foreground">Chọn địa chỉ đã lưu trong tài khoản</label><StyledSelect id="savedAddress" value={selectedAddressId} onChange={(event) => {
            const addressId = event.target.value
            setSelectedAddressId(addressId)
            const address = savedAddresses.find((entry) => entry.id === addressId)
            setRecipientName(address?.recipient_name ?? '')
            setRecipientPhone(address?.phone ?? '')
            setStreet(address?.street ?? '')
            setProvinceName(address?.province ?? '')
            setProvinceCode('')
            setWardName(address?.ward ?? '')
            setLocationError('')
          }} className={inputClass}><option value="">Tự nhập địa chỉ mới</option>{savedAddresses.map((address) => <option key={address.id} value={address.id}>{address.recipient_name} · {address.phone} — {address.street}, {address.ward}, {address.province}</option>)}</StyledSelect></div>}
          <Field id="fullName" label="Họ và tên" required maxLength={120} autoComplete="name" className="sm:col-span-2" value={recipientName} onChange={(event) => setRecipientName(event.target.value)} />
          <Field id="phone" label="Số điện thoại" type="tel" required autoComplete="tel" maxLength={10} minLength={10} pattern="0[0-9]{9}" inputMode="numeric" title="Số điện thoại gồm đúng 10 chữ số và bắt đầu bằng 0" value={recipientPhone} onChange={(event) => setRecipientPhone(event.target.value.replace(/\D/g, '').slice(0, 10))} onInput={(event) => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 10) }} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="province" className="text-sm font-medium text-foreground">Tỉnh / Thành phố</label>
            <StyledSelect
              id="province"
              name="province"
              required
              autoComplete="address-level1"
              className={inputClass}
              value={provinceName}
              disabled={loadingProvinces || provinces.length === 0}
              onChange={(event) => {
                const selectedProvince = provinces.find((province) => province.name === event.target.value)
                setProvinceName(selectedProvince?.name ?? '')
                setProvinceCode(selectedProvince ? String(selectedProvince.code) : '')
                setWardName('')
                setSelectedAddressId('')
              }}
            >
              <option value="">{loadingProvinces ? 'Đang tải tỉnh thành...' : 'Chọn tỉnh / thành phố'}</option>
              {provinceName && !provinces.some((province) => province.name === provinceName) && <option value={provinceName}>{provinceName}</option>}
              {provinces.map((province) => (
                <option key={province.code} value={province.name}>{province.name}</option>
              ))}
            </StyledSelect>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ward" className="text-sm font-medium text-foreground">Phường / Xã / Đặc khu</label>
            <StyledSelect
              id="ward"
              name="ward"
              required
              autoComplete="address-level2"
              className={inputClass}
              disabled={!provinceCode || loadingWards || wards.length === 0}
              value={wardName}
              onChange={(event) => { setWardName(event.target.value); setSelectedAddressId('') }}
            >
              <option value="">
                {!provinceCode ? 'Chọn tỉnh / thành phố trước' : loadingWards ? 'Đang tải phường / xã...' : 'Chọn phường / xã'}
              </option>
              {wardName && !wards.some((ward) => ward.name === wardName) && <option value={wardName}>{wardName}</option>}
              {wards.map((ward) => (
                <option key={ward.code} value={ward.name}>{ward.name}</option>
              ))}
            </StyledSelect>
          </div>
          {locationError && <p role="alert" className="text-xs text-destructive sm:col-span-2">{locationError}</p>}
          <Field id="street" label="Số nhà, tên đường" required maxLength={255} autoComplete="street-address" value={street} onChange={(event) => setStreet(event.target.value)} />
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="note" className="text-sm font-medium text-foreground">
              Ghi chú (không bắt buộc)
            </label>
            <textarea id="note" name="note" rows={3} maxLength={1000} className={cn(inputClass, 'h-auto min-h-24 py-3')} />
          </div>
        </fieldset>

        <fieldset className="rounded-2xl border border-border bg-card p-5 shadow-[0_10px_36px_-30px_rgba(45,39,28,.35)] sm:p-7">
          <legend className="px-1 font-serif text-2xl text-foreground">Phương thức thanh toán</legend>
          <div className="flex flex-col gap-3">
            {paymentMethods.map((m) => (
              <label
                key={m.value}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-all',
                  payment === m.value ? 'border-primary bg-secondary/55 shadow-sm ring-1 ring-primary/10' : 'border-border bg-background hover:border-primary/40 hover:bg-secondary/20',
                  ((m.value === 'ewallet' && !paymentDetails.vnpayEnabled) || (m.value === 'sepay' && !paymentDetails.sepayEnabled)) && 'cursor-not-allowed opacity-60',
                )}
              >
                <input
                  type="radio"
                  name="payment"
                  value={m.value}
                  checked={payment === m.value}
                  disabled={(m.value === 'ewallet' && !paymentDetails.vnpayEnabled) || (m.value === 'sepay' && !paymentDetails.sepayEnabled)}
                  onChange={() => setPayment(m.value)}
                  className="mt-0.5 size-4 accent-[var(--foreground)]"
                />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="block text-sm font-semibold text-foreground">{m.label}</span>
                      {payment === m.value && <span className="rounded-full bg-background px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-primary">Đã chọn</span>}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">{m.value === 'ewallet' && !paymentDetails.vnpayEnabled ? 'VNPay chưa được cấu hình, hiện chưa thể chọn.' : m.value === 'sepay' && !paymentDetails.sepayEnabled ? 'SePay sandbox chưa được cấu hình.' : m.note}</span>
                  </span>
              </label>
            ))}
          </div>
          {payment === 'bank_transfer' && (
            <p className="mt-3 border-l-2 border-border pl-3 text-xs leading-relaxed text-muted-foreground">
              Sau khi đặt hàng, chuyển đúng số tiền và ghi mã đơn hàng trong nội dung. {paymentDetails.bankName && paymentDetails.bankAccount ? `Tài khoản nhận: ${paymentDetails.bankName} · ${paymentDetails.bankAccount} · ${paymentDetails.bankAccountName}.` : 'Thông tin tài khoản sẽ hiển thị sau khi cửa hàng cấu hình BANK_NAME, BANK_ACCOUNT_NO và BANK_ACCOUNT_NAME.'} Cửa hàng sẽ đối soát thủ công.
            </p>
          )}
          {payment === 'ewallet' && paymentDetails.vnpayEnabled && (
            <p className="mt-3 border-l-2 border-border pl-3 text-xs leading-relaxed text-muted-foreground">
              Sau khi đặt đơn, bạn sẽ được chuyển đến cổng VNPay. Trạng thái đơn chỉ đổi sang đã thanh toán sau khi máy chủ xác minh IPN có chữ ký hợp lệ từ VNPay.
            </p>
          )}
        </fieldset>
      </div>

      <div className="lg:sticky lg:top-32 lg:self-start">
        <OrderSummary subtotal={subtotal} discount={couponDiscount} shippingFee={shippingFee} freeShippingThreshold={freeShippingThreshold}>
          <section aria-labelledby="coupon-title" className="rounded-xl border border-border bg-secondary/35 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background text-primary ring-1 ring-border"><TicketPercent className="size-4" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 id="coupon-title" className="text-sm font-semibold">Mã giảm giá</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">Nhập mã ưu đãi để giảm tiền đơn hàng</p>
                  </div>
                  {couponCode && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700"><CheckCircle2 size={13} aria-hidden="true" /> Đã áp dụng</span>}
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    id="couponCodeInput"
                    value={couponInput}
                    onChange={(event) => {
                      setCouponInput(event.target.value.toUpperCase())
                      if (couponCode) {
                        setCouponCode('')
                        setCouponDiscount(0)
                        setCouponDetails(null)
                        setCouponMessage('')
                      }
                    }}
                    onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void applyCoupon() } }}
                    maxLength={30}
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="Mã giảm giá"
                    className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm font-medium uppercase tracking-wide outline-none transition placeholder:font-normal placeholder:normal-case placeholder:tracking-normal focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15"
                    placeholder="Nhập mã giảm giá"
                  />
                  <button type="button" onClick={() => void applyCoupon()} disabled={couponBusy || !couponInput.trim()} className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                    {couponBusy ? 'Đang kiểm tra…' : 'Áp dụng'}
                  </button>
                </div>
                {couponCode && couponDetails && (
                  <div className="mt-3 rounded-lg border border-emerald-200/80 bg-emerald-50/70 p-3 text-xs text-emerald-950">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">Ưu đãi {couponCode}</p>
                        <p className="mt-1 leading-relaxed">
                          {couponDetails.discountType === 'percent' ? `Giảm ${couponDetails.value}%` : `Giảm ${formatPrice(couponDetails.value)}`}
                          {couponDetails.productLabel ? ` trên ${couponDetails.productLabel.toLowerCase()}` : ' trên đơn hàng'}
                          {couponDetails.maxDiscount ? `, tối đa ${formatPrice(couponDetails.maxDiscount)}` : ''}
                          {couponDetails.firstOrderOnly ? ' · chỉ áp dụng cho đơn đầu tiên' : ''}.
                        </p>
                      </div>
                      <button type="button" onClick={() => { setCouponCode(''); setCouponInput(''); setCouponDiscount(0); setCouponDetails(null); setCouponMessage(''); }} aria-label={`Bỏ mã ${couponCode}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-emerald-800 transition hover:bg-emerald-100"><X size={15} /></button>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3 border-t border-emerald-200/70 pt-2 font-medium">
                      <span>Bạn tiết kiệm</span><span>−{formatPrice(couponDiscount)}</span>
                    </div>
                  </div>
                )}
                {!couponCode && couponMessage && <p role="status" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700">{couponMessage}</p>}
                <input type="hidden" name="couponCode" value={couponCode} />
              </div>
            </div>
          </section>
          <ul aria-label="Sản phẩm trong đơn hàng" className="flex flex-col gap-3 border-t border-border pt-4">
            {items.map((item) => (
              <li key={item.variantId} className="flex items-center gap-3 rounded-xl border border-border/80 bg-background p-2.5">
                <div className="relative aspect-[3/4] w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                  <Image src={item.imageUrl} alt="" fill unoptimized={/^https?:\/\//i.test(item.imageUrl)} sizes="48px" className="object-cover" />
                </div>
                <div className="flex-1 text-xs">
                  <p className="font-medium">{item.name}</p>
                  <p className="text-muted-foreground">
                    {item.colorName} / {item.sizeName} × {item.quantity}
                  </p>
                </div>
                <p className="shrink-0 text-xs font-medium">{formatPrice(item.unitPrice * item.quantity)}</p>
              </li>
            ))}
          </ul>
          {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:bg-primary/90 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
          >
            {submitting ? 'Đang xử lý...' : 'Đặt hàng'}
          </button>
        </OrderSummary>
      </div>
    </form>
  )
}
