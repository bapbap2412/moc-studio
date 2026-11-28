'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { createAddress, deleteAddress, setDefaultAddress, updateAddress, type ProfileActionState } from '@/app/tai-khoan/actions'

export type AccountAddress = {
  id: string
  recipient_name: string
  phone: string
  province: string
  ward: string
  street: string
  is_default: number
}

const inputClass = 'h-10 w-full border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/30'

export function AddressBook({ addresses }: { addresses: AccountAddress[] }) {
  const [editing, setEditing] = useState<AccountAddress | null | undefined>(undefined)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [pending, startTransition] = useTransition()

  function run(action: () => Promise<ProfileActionState>) {
    startTransition(async () => {
      const result = await action()
      setMessage(result.message)
      setIsError(!result.ok)
      if (result.ok) setEditing(undefined)
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    run(() => editing ? updateAddress(editing.id, formData) : createAddress(formData))
  }

  return (
    <section className="mt-6 rounded-xl border border-border p-6" aria-labelledby="address-book-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="address-book-title" className="text-lg font-semibold">Sổ địa chỉ</h2><p className="mt-1 text-sm text-muted-foreground">Quản lý địa chỉ giao hàng và chọn địa chỉ mặc định.</p></div>
        {editing === undefined && <button type="button" onClick={() => { setMessage(''); setEditing(null) }} className="h-10 border border-border px-4 text-sm hover:bg-secondary">Thêm địa chỉ</button>}
      </div>

      {addresses.length ? <ul className="mt-5 divide-y divide-border border-y border-border">{addresses.map((address) => <li key={address.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="text-sm"><p className="font-medium">{address.recipient_name} <span className="font-normal text-muted-foreground">· {address.phone}</span>{Number(address.is_default) === 1 && <span className="ml-2 inline-flex rounded-full bg-secondary px-2 py-0.5 text-xs">Mặc định</span>}</p><p className="mt-1 text-muted-foreground">{address.street}, {address.ward}, {address.province}</p></div>
        <div className="flex flex-wrap gap-2 text-sm"><button type="button" onClick={() => { setMessage(''); setEditing(address) }} className="underline underline-offset-4">Sửa</button>{Number(address.is_default) !== 1 && <button type="button" disabled={pending} onClick={() => run(() => setDefaultAddress(address.id))} className="underline underline-offset-4 disabled:opacity-50">Đặt mặc định</button>}<button type="button" disabled={pending} onClick={() => { if (window.confirm('Bạn có chắc muốn xóa địa chỉ này?')) run(() => deleteAddress(address.id)) }} className="text-destructive underline underline-offset-4 disabled:opacity-50">Xóa</button></div>
      </li>)}</ul> : <p className="mt-5 border-y border-border py-4 text-sm text-muted-foreground">Bạn chưa lưu địa chỉ giao hàng nào.</p>}

      {editing !== undefined && <form onSubmit={submit} className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
        <h3 className="font-medium sm:col-span-2">{editing ? 'Chỉnh sửa địa chỉ' : 'Địa chỉ mới'}</h3>
        <label className="grid gap-1.5 text-sm">Tên người nhận<input name="recipientName" required maxLength={120} autoComplete="name" defaultValue={editing?.recipient_name ?? ''} className={inputClass} /></label>
        <label className="grid gap-1.5 text-sm">Số điện thoại<input name="phone" type="tel" required maxLength={10} minLength={10} pattern="0[0-9]{9}" inputMode="numeric" autoComplete="tel" defaultValue={editing?.phone ?? ''} className={inputClass} /></label>
        <label className="grid gap-1.5 text-sm">Tỉnh / thành phố<input name="province" required maxLength={100} autoComplete="address-level1" defaultValue={editing?.province ?? ''} className={inputClass} /></label>
        <label className="grid gap-1.5 text-sm">Phường / xã<input name="ward" required maxLength={100} autoComplete="address-level2" defaultValue={editing?.ward ?? ''} className={inputClass} /></label>
        <label className="grid gap-1.5 text-sm sm:col-span-2">Số nhà, tên đường<input name="street" required maxLength={255} autoComplete="street-address" defaultValue={editing?.street ?? ''} className={inputClass} /></label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="isDefault" defaultChecked={Boolean(editing?.is_default) || addresses.length === 0} />Đặt làm địa chỉ mặc định</label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button type="submit" disabled={pending} className="h-10 bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50">{pending ? 'Đang lưu...' : 'Lưu địa chỉ'}</button><button type="button" disabled={pending} onClick={() => setEditing(undefined)} className="h-10 border border-border px-4 text-sm">Hủy</button></div>
      </form>}
      {message && <p role={isError ? 'alert' : 'status'} className={`mt-4 text-sm ${isError ? 'text-destructive' : 'text-emerald-700'}`}>{message}</p>}
    </section>
  )
}
