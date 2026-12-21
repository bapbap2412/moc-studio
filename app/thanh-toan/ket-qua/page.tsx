import Link from "next/link";
import { SePayResultCard } from "@/components/checkout/sepay-result-card";

export const dynamic = "force-dynamic";

export default async function SePayResultPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; result?: string }>;
}) {
  const { order, result } = await searchParams;

  return order ? (
    <SePayResultCard orderCode={order} result={result} />
  ) : (
    <main className="mx-auto flex min-h-[62vh] w-full max-w-3xl items-center px-4 py-12 sm:py-16">
      <section className="w-full rounded-3xl border border-border bg-card p-7 shadow-[0_24px_70px_-42px_rgba(45,39,28,.42)] sm:p-10">
        <h1 className="font-serif text-3xl">Không tìm thấy mã đơn hàng</h1>
        <p className="mt-3 text-muted-foreground">Vui lòng mở đơn hàng trong tài khoản để xem trạng thái thanh toán.</p>
        <Link href="/tai-khoan/don-hang" className="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground">Xem đơn hàng</Link>
      </section>
    </main>
  );
}
