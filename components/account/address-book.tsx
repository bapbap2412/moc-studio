'use client'

import { useEffect, useState, useTransition, type FormEvent } from 'react'
import { createAddress, deleteAddress, setDefaultAddress, updateAddress, type ProfileActionState } from '@/app/tai-khoan/actions'
import { StyledSelect } from '@/components/ui/styled-select'

export type AccountAddress = {
  id: string
  recipient_name: string
  phone: string
  province: string
  ward: string
  street: string
  is_default: number
}

const inputClass = 'h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/30'
type Province = { code: number; name: string }
type Ward = { code: number; name: string }

export function AddressBook({ addresses }: { addresses: AccountAddress[] }) {
  const [editing, setEditing] = useState<AccountAddress | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<AccountAddress | null>(null)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [pending, startTransition] = useTransition()
  const [provinces, setProvinces] = useState<Province[]>([])
  const [provinceCode, setProvinceCode] = useState('')
  const [provinceName, setProvinceName] = useState('')
  const [wards, setWards] = useState<Ward[]>([])
  const [wardName, setWardName] = useState('')
  const [loadingProvinces, setLoadingProvinces] = useState(false)
  const [loadingWards, setLoadingWards] = useState(false)
  const [locationError, setLocationError] = useState('')

  useEffect(() => {
    if (editing === undefined) return
    const controller = new AbortController()
    setLoadingProvinces(true)
    fetch('https://provinces.open-api.vn/api/v2/p/', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Không thể tải danh sách tỉnh thành.')
        return response.json() as Promise<Province[]>
      })
      .then(setProvinces)
      .catch((error: unknown) => {
        if (error instanceof Error && error.name !== 'AbortError') setLocationError('Không tải được danh sách tỉnh / thành phố. Vui lòng thử lại.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoadingProvinces(false) })
    return () => controller.abort()
  }, [editing])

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
    fetch(`https://provinces.open-api.vn/api/v2/p/${provinceCode}?depth=2`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Không thể tải danh sách phường xã.')
        return response.json() as Promise<{ wards?: Ward[] }>
      })
      .then((province) => setWards(province.wards ?? []))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name !== 'AbortError') {
          setWards([])
          setLocationError('Không tải được danh sách phường / xã. Vui lòng chọn lại tỉnh / thành phố.')
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoadingWards(false) })
    return () => controller.abort()
  }, [provinceCode])

  function run(action: () => Promise<ProfileActionState>) {
    startTransition(async () => {
      const result = await action()
      setMessage(result.message)
      setIsError(!result.ok)
      if (result.ok) {
        setEditing(undefined)
        setDeleting(null)
      }
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    run(() => editing ? updateAddress(editing.id, formData) : createAddress(formData))
  }

  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)] sm:p-7" aria-labelledby="address-book-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="address-book-title" className="font-serif text-xl">Địa chỉ giao hàng</h2><p className="mt-1 text-sm text-muted-foreground">Quản lý địa chỉ giao hàng và chọn địa chỉ mặc định.</p></div>
        {editing === undefined && <button type="button" onClick={() => { setMessage(''); setLocationError(''); setProvinceName(''); setProvinceCode(''); setWardName(''); setEditing(null) }} className="h-10 rounded-full border border-border px-5 text-sm transition hover:bg-secondary">Thêm địa chỉ</button>}
      </div>

      {addresses.length ? <ul className="mt-5 divide-y divide-border rounded-xl border border-border px-4">{addresses.map((address) => <li key={address.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="text-sm"><p className="font-medium">{address.recipient_name} <span className="font-normal text-muted-foreground">· {address.phone}</span>{Number(address.is_default) === 1 && <span className="ml-2 inline-flex rounded-full bg-secondary px-2 py-0.5 text-xs">Mặc định</span>}</p><p className="mt-1 text-muted-foreground">{address.street}, {address.ward}, {address.province}</p></div>
        <div className="flex flex-wrap gap-2 text-sm"><button type="button" onClick={() => { setMessage(''); setLocationError(''); setProvinceCode(''); setProvinceName(address.province); setWardName(address.ward); setEditing(address) }} className="underline underline-offset-4">Sửa</button>{Number(address.is_default) !== 1 && <button type="button" disabled={pending} onClick={() => run(() => setDefaultAddress(address.id))} className="underline underline-offset-4 disabled:opacity-50">Đặt mặc định</button>}<button type="button" disabled={pending} onClick={() => setDeleting(address)} className="text-destructive underline underline-offset-4 disabled:opacity-50">Xóa</button></div>
      </li>)}</ul> : <p className="mt-5 border-y border-border py-4 text-sm text-muted-foreground">Bạn chưa lưu địa chỉ giao hàng nào.</p>}

      {editing !== undefined && <form onSubmit={submit} className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
        <h3 className="font-medium sm:col-span-2">{editing ? 'Chỉnh sửa địa chỉ' : 'Địa chỉ mới'}</h3>
        <label className="grid gap-1.5 text-sm">Tên người nhận<input name="recipientName" required maxLength={120} autoComplete="name" defaultValue={editing?.recipient_name ?? ''} className={inputClass} /></label>
        <label className="grid gap-1.5 text-sm">Số điện thoại<input name="phone" type="tel" required maxLength={10} minLength={10} pattern="0[0-9]{9}" inputMode="numeric" autoComplete="tel" defaultValue={editing?.phone ?? ''} className={inputClass} /></label>
        <label className="grid gap-1.5 text-sm">Tỉnh / thành phố<StyledSelect name={provinceCode || !provinceName ? 'province' : undefined} required autoComplete="address-level1" value={provinceName} disabled={loadingProvinces || provinces.length === 0} onChange={(event) => { setProvinceName(event.target.value); setWardName(''); setLocationError('') }} className={inputClass}><option value="">{loadingProvinces ? 'Đang tải tỉnh / thành phố...' : 'Chọn tỉnh / thành phố'}</option>{provinceName && !provinces.some((province) => province.name === provinceName) && <option value={provinceName}>{provinceName}</option>}{provinces.map((province) => <option key={province.code} value={province.name}>{province.name}</option>)}</StyledSelect>{provinceName && !provinceCode && <input type="hidden" name="province" value={provinceName} />}</label>
        <label className="grid gap-1.5 text-sm">Phường / xã<StyledSelect name={provinceCode || !wardName ? 'ward' : undefined} required autoComplete="address-level2" value={wardName} disabled={!provinceCode || loadingWards || wards.length === 0} onChange={(event) => setWardName(event.target.value)} className={inputClass}><option value="">{!provinceCode ? 'Chọn tỉnh / thành phố trước' : loadingWards ? 'Đang tải phường / xã...' : 'Chọn phường / xã'}</option>{wardName && !wards.some((ward) => ward.name === wardName) && <option value={wardName}>{wardName}</option>}{wards.map((ward) => <option key={ward.code} value={ward.name}>{ward.name}</option>)}</StyledSelect>{wardName && !provinceCode && <input type="hidden" name="ward" value={wardName} />}</label>
        {locationError && <p role="alert" className="text-xs text-destructive sm:col-span-2">{locationError}</p>}
        <label className="grid gap-1.5 text-sm sm:col-span-2">Số nhà, tên đường<input name="street" required maxLength={255} autoComplete="street-address" defaultValue={editing?.street ?? ''} className={inputClass} /></label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="isDefault" defaultChecked={Boolean(editing?.is_default) || addresses.length === 0} />Đặt làm địa chỉ mặc định</label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button type="submit" disabled={pending} className="h-10 rounded-full bg-primary px-5 text-sm text-primary-foreground disabled:opacity-50">{pending ? 'Đang lưu...' : 'Lưu địa chỉ'}</button><button type="button" disabled={pending} onClick={() => setEditing(undefined)} className="h-10 rounded-full border border-border px-5 text-sm">Hủy</button></div>
      </form>}
      {deleting && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setDeleting(null) }}>
        <section role="dialog" aria-modal="true" aria-labelledby="delete-address-title" className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <h3 id="delete-address-title" className="font-serif text-xl">Xóa địa chỉ giao hàng?</h3>
          <p className="mt-2 text-sm text-muted-foreground">Bạn có chắc muốn xóa địa chỉ của <span className="font-medium text-foreground">{deleting.recipient_name}</span>? Thao tác này không thể hoàn tác.</p>
          <p className="mt-2 text-sm text-muted-foreground">{deleting.street}, {deleting.ward}, {deleting.province}</p>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" disabled={pending} onClick={() => setDeleting(null)} className="h-10 rounded-full border border-border px-5 text-sm transition hover:bg-secondary disabled:opacity-50">Giữ lại</button>
            <button type="button" disabled={pending} onClick={() => run(() => deleteAddress(deleting.id))} className="h-10 rounded-full bg-destructive px-5 text-sm text-destructive-foreground transition hover:opacity-90 disabled:opacity-50">{pending ? 'Đang xóa...' : 'Xóa địa chỉ'}</button>
          </div>
        </section>
      </div>}
      {message && <p role={isError ? 'alert' : 'status'} className={`mt-4 text-sm ${isError ? 'text-destructive' : 'text-emerald-700'}`}>{message}</p>}
    </section>
  )
}
