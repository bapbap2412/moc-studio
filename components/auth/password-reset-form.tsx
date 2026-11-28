"use client";

import { useState } from "react";
import Link from "next/link";

export function PasswordResetForm({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const formElement = event.currentTarget;
    const payload = token
      ? { action: "reset", token, password: String(form.get("password") ?? "") }
      : { action: "request", email: String(form.get("email") ?? "").trim() };
    try {
      const response = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { message?: string };
      setMessage(result.message ?? "Không thể xử lý yêu cầu.");
      setSuccess(response.ok);
      if (response.ok && token) formElement.reset();
    } catch {
      setMessage("Không thể kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-4">
      {token ? (
        <label className="block text-sm" htmlFor="password">Mật khẩu mới
          <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required className="mt-2 h-12 w-full border border-input bg-background px-3" />
        </label>
      ) : (
        <label className="block text-sm" htmlFor="email">Email tài khoản
          <input id="email" name="email" type="email" autoComplete="email" maxLength={255} required className="mt-2 h-12 w-full border border-input bg-background px-3" />
        </label>
      )}
      <button disabled={busy || success && Boolean(token)} className="h-12 bg-primary px-6 text-sm text-primary-foreground disabled:opacity-60">
        {busy ? "Đang xử lý…" : token ? "Cập nhật mật khẩu" : "Gửi liên kết đặt lại"}
      </button>
      {message && <p role={success ? "status" : "alert"} className="text-sm text-muted-foreground">{message}</p>}
      {success && token && <Link href="/dang-nhap" className="inline-block text-sm underline">Đến trang đăng nhập</Link>}
    </form>
  );
}
