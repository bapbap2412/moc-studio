import type { Metadata } from "next";
import { PasswordResetForm } from "@/components/auth/password-reset-form";

export const metadata: Metadata = { title: "Quên mật khẩu" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <main className="mx-auto min-h-[55vh] max-w-xl px-4 py-16">
      <h1 className="font-serif text-4xl">{token ? "Đặt mật khẩu mới" : "Quên mật khẩu?"}</h1>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        {token ? "Liên kết có hiệu lực trong 30 phút. Hãy chọn mật khẩu mới cho tài khoản của bạn." : "Nhập email đã đăng ký. Nếu email thuộc tài khoản MỘC, chúng tôi sẽ gửi liên kết đặt lại mật khẩu."}
      </p>
      <PasswordResetForm token={token ?? ""} />
    </main>
  );
}
