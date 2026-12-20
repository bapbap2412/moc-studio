'use client'

import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { updateAccountProfile, type ProfileActionState } from '@/app/tai-khoan/actions'
import { cn } from '@/lib/utils'

const inputClass = 'h-12 w-full rounded-lg border border-input bg-background px-3.5 text-sm outline-none transition focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring/30'
const initialState: ProfileActionState = { ok: false, message: '' }

function SaveButton() {
  const { pending } = useFormStatus()
  return <button type="submit" disabled={pending} className="h-11 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-60">{pending ? 'Đang lưu...' : 'Lưu thay đổi'}</button>
}

export function AccountProfileForm({ fullName, phone, dateOfBirth }: { fullName: string; phone: string; dateOfBirth: string }) {
  const [state, formAction] = useActionState(updateAccountProfile, initialState)
  return (
    <form action={formAction} className="mt-6 grid gap-5 border-t border-border pt-6 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5"><label htmlFor="fullName" className="text-sm text-muted-foreground">Họ và tên</label><input id="fullName" name="fullName" required maxLength={120} autoComplete="name" defaultValue={fullName} className={inputClass} /></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="phone" className="text-sm text-muted-foreground">Số điện thoại</label><input id="phone" name="phone" type="tel" required maxLength={10} minLength={10} pattern="0[0-9]{9}" inputMode="numeric" title="Số điện thoại gồm đúng 10 chữ số và bắt đầu bằng 0" onInput={(event) => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 10) }} autoComplete="tel" defaultValue={phone} className={inputClass} /></div>
      <div className="flex flex-col gap-1.5 sm:col-span-2"><label htmlFor="dateOfBirth" className="text-sm text-muted-foreground">Ngày sinh</label><input id="dateOfBirth" name="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} defaultValue={dateOfBirth} className={inputClass} /><p className="text-xs text-muted-foreground">Ngày sinh dùng để cấp voucher sinh nhật theo hạng thành viên.</p></div>
      <div className="border-t border-border pt-5 sm:col-span-2"><h3 className="font-serif text-lg">Đổi mật khẩu</h3><p className="mt-1 text-xs text-muted-foreground">Để trống nếu bạn không muốn thay đổi mật khẩu.</p></div>
      <div className="flex flex-col gap-1.5 sm:col-span-2"><label htmlFor="currentPassword" className="text-sm text-muted-foreground">Mật khẩu hiện tại</label><input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" className={inputClass} /></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="newPassword" className="text-sm text-muted-foreground">Mật khẩu mới</label><input id="newPassword" name="newPassword" type="password" minLength={8} autoComplete="new-password" className={inputClass} /></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="confirmPassword" className="text-sm text-muted-foreground">Xác nhận mật khẩu mới</label><input id="confirmPassword" name="confirmPassword" type="password" minLength={8} autoComplete="new-password" className={inputClass} /></div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2"><SaveButton />{state.message && <p role={state.ok ? 'status' : 'alert'} className={cn('text-sm', state.ok ? 'text-emerald-700' : 'text-destructive')}>{state.message}</p>}</div>
    </form>
  )
}
