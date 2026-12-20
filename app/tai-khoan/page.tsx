
import Link from "next/link";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2/promise";
import { getSession } from "@/lib/session";
import pool from "@/lib/db";
import { LogoutButton } from "@/components/auth/logout-button";
import { AccountProfileForm } from "@/components/account/account-profile-form";
import { AddressBook, type AccountAddress } from "@/components/account/address-book";
import { CustomerOrderStatuses, type CustomerOrderStatus } from "@/components/orders/customer-order-statuses";
import { issueBirthdayVoucher, reconcileLoyaltyTier } from "@/lib/loyalty";
import { BadgeCheck, Gem, UserRound } from "lucide-react";

type AccountRow = RowDataPacket & {
  full_name: string;
  phone: string | null;
  date_of_birth: string | null;
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { payment } = await searchParams;
  const session = await getSession();

  if (!session) {
    redirect("/dang-nhap");
  }

  if (session.role === "admin") {
    redirect("/admin");
  }

  const [rows] = await pool.execute<AccountRow[]>(
    "SELECT full_name, phone, DATE_FORMAT(date_of_birth, '%Y-%m-%d') AS date_of_birth FROM users WHERE id = ? AND role = 'customer' LIMIT 1",
    [session.userId],
  );
  const account = rows[0];

  if (!account) redirect("/dang-nhap");

  const [addressRows] = await pool.execute<(RowDataPacket & AccountAddress)[]>(
    `SELECT id, recipient_name, phone, province, ward, street, is_default
     FROM addresses
     WHERE user_id = ?
     ORDER BY is_default DESC, id`,
    [session.userId],
  );

  const [orderRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, code, status, payment_status, total,
      DATE_FORMAT(created_at, '%d/%m/%Y %H:%i') AS created_at
     FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`,
    [session.userId],
  );
  const orders: CustomerOrderStatus[] = orderRows.map((row) => ({
    id: String(row.id),
    code: String(row.code),
    status: String(row.status),
    payment_status: String(row.payment_status),
    total: Number(row.total),
    created_at: String(row.created_at),
  }));
  let loyalty: { enabled: boolean; points: number; tier: string; vouchers: RowDataPacket[] } = {
    enabled: true,
    points: 0,
    tier: "Member",
    vouchers: [],
  };
  const loyaltyConnection = await pool.getConnection();
  try {
    await loyaltyConnection.beginTransaction();
    const current = await reconcileLoyaltyTier(loyaltyConnection, session.userId);
    await issueBirthdayVoucher(loyaltyConnection, session.userId);
    const [voucherRows] = await loyaltyConnection.execute<RowDataPacket[]>(
      `SELECT code, discount_type, value, max_discount, ends_at FROM coupons
       WHERE user_id = ? AND is_active = 1 AND used_count = 0 AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY ends_at, id LIMIT 20`,
      [session.userId],
    );
    await loyaltyConnection.commit();
    loyalty.points = current.points;
    loyalty.tier = current.tier;
    loyalty.vouchers = voucherRows;
  } catch (error) {
    await loyaltyConnection.rollback();
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "ER_NO_SUCH_TABLE" || code === "ER_BAD_FIELD_ERROR") {
      loyalty.enabled = false;
    } else {
      throw error;
    }
  } finally {
    loyaltyConnection.release();
  }

  return (
    <main className="min-h-[70vh] bg-background px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <p className="text-sm text-muted-foreground">MỘC Studio <span className="mx-1.5">/</span> Tài khoản</p>

        <header className="mt-5 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-border bg-card p-6 shadow-[0_12px_40px_-30px_rgba(45,39,28,.4)] sm:p-8">
          <div><p className="text-xs font-medium uppercase tracking-[.18em] text-muted-foreground">Thông tin cá nhân</p><h1 className="mt-2 font-serif text-3xl sm:text-4xl">Tài khoản của tôi</h1><p className="mt-2 text-sm text-muted-foreground">Xin chào, chào mừng bạn quay lại MỘC Studio.</p><p className="mt-3 text-sm font-medium">{session.email}</p></div>
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-primary"><UserRound className="h-6 w-6" aria-hidden="true" /></div>
        </header>

        {payment === "processing" && <p role="status" className="mt-4 rounded-xl border border-border bg-secondary p-4 text-sm">VNPay đã trả kết quả. Đơn hàng sẽ hiển thị đã thanh toán sau khi máy chủ xác nhận IPN.</p>}
        {payment === "failed" && <p role="status" className="mt-4 rounded-xl border border-border bg-secondary p-4 text-sm">Giao dịch VNPay chưa thành công. Bạn có thể kiểm tra trạng thái đơn hàng bên dưới hoặc liên hệ cửa hàng.</p>}
        {payment === "unverified" && <p role="alert" className="mt-4 rounded-xl border border-border bg-secondary p-4 text-sm">Không xác minh được kết quả trả về từ VNPay. Hãy kiểm tra trạng thái đơn hàng bên dưới.</p>}

        <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)] sm:p-7">
          <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary"><UserRound className="h-4 w-4 text-primary" aria-hidden="true" /></span><div><h2 className="font-serif text-xl">Thông tin tài khoản</h2><p className="mt-0.5 text-xs text-muted-foreground">Cập nhật thông tin liên hệ và bảo mật</p></div></div>

          <div className="mt-5 rounded-xl bg-secondary/60 p-4">
            <p className="text-sm text-muted-foreground">Email</p>
            <p className="mt-1 font-medium">{session.email}</p>
          </div>

          <AccountProfileForm
            fullName={account.full_name}
            phone={account.phone ?? ""}
            dateOfBirth={account.date_of_birth ?? ""}
          />

          
        </section>
        <AddressBook addresses={addressRows.map((address) => ({ ...address, is_default: Number(address.is_default) }))} />
        {loyalty.enabled ? <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-[0_8px_30px_-24px_rgba(45,39,28,.35)] sm:p-7" aria-labelledby="loyalty-title">
          <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary"><Gem className="h-4 w-4 text-primary" aria-hidden="true" /></span><div><h2 id="loyalty-title" className="font-serif text-xl">Thành viên MỘC</h2><p className="text-xs text-muted-foreground">Đặc quyền dành riêng cho bạn</p></div></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-secondary/70 p-4"><p className="text-xs text-muted-foreground">Hạng thành viên</p><p className="mt-1 flex items-center gap-2 text-lg font-semibold"><BadgeCheck className="h-4 w-4 text-primary" />{loyalty.tier}</p></div><div className="rounded-xl bg-secondary/70 p-4"><p className="text-xs text-muted-foreground">Điểm còn hiệu lực</p><p className="mt-1 text-lg font-semibold">{loyalty.points.toLocaleString("vi-VN")} <span className="text-sm font-normal">điểm</span></p></div></div>
          <p className="mt-3 text-xs text-muted-foreground">Mỗi 1.000₫ giá trị đơn hàng hoàn tất và đã thanh toán được tích 1 điểm. Điểm hết hạn sau 365 ngày.</p>
          <h3 className="mt-5 text-sm font-medium">Voucher của bạn</h3>
          {loyalty.vouchers.length ? <ul className="mt-2 space-y-2 text-sm">{loyalty.vouchers.map((voucher) => <li key={String(voucher.code)} className="flex flex-wrap justify-between gap-2 border-t border-border pt-2"><span><strong>{String(voucher.code)}</strong> · giảm {voucher.discount_type === "percent" ? `${Number(voucher.value)}%${voucher.max_discount ? ` (tối đa ${Number(voucher.max_discount).toLocaleString("vi-VN")}₫)` : ""}` : `${Number(voucher.value).toLocaleString("vi-VN")}₫`}</span><span className="text-muted-foreground">{voucher.ends_at ? `Hết hạn ${new Date(voucher.ends_at).toLocaleDateString("vi-VN")}` : "Không thời hạn"}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">Chưa có voucher. Voucher nâng hạng sẽ xuất hiện tại đây.</p>}
        </section> : <section className="mt-6 rounded-2xl border border-border bg-card p-6"><h2 className="font-serif text-xl">Thành viên MỘC</h2><p className="mt-2 text-sm text-muted-foreground">Thông tin điểm và voucher sẽ hiển thị sau khi cửa hàng cập nhật dữ liệu thành viên.</p></section>}
        <CustomerOrderStatuses orders={orders} title="Đơn hàng của tôi" />
      </div>
    </main>
  );
}
