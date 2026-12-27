import Link from "next/link";
import { ArrowDownRight, Snowflake } from "lucide-react";

export function WinterSale() {
  return (
    <section aria-labelledby="winter-sale-heading" className="mx-auto max-w-7xl px-4 pt-12 md:px-8 md:pt-16">
      <div className="relative isolate overflow-hidden rounded-[1.75rem] bg-[radial-gradient(circle_at_82%_15%,rgba(255,255,255,.95),transparent_24%),linear-gradient(135deg,#dcecf1_0%,#f4f8f7_50%,#c9dfe8_100%)] px-6 py-8 text-[#263e4a] shadow-sm ring-1 ring-[#b7cdd5]/70 sm:px-10 sm:py-10 md:px-14">
        <div aria-hidden="true" className="absolute -right-12 -top-20 -z-10 size-64 rounded-full border border-white/80 sm:size-80" />
        <div aria-hidden="true" className="absolute -right-3 -top-11 -z-10 size-44 rounded-full border border-[#a8c5d0]/50 sm:size-56" />
        <Snowflake aria-hidden="true" className="absolute right-[26%] top-8 -z-10 size-7 rotate-12 text-white/80 sm:right-[31%] sm:size-9" />
        <Snowflake aria-hidden="true" className="absolute bottom-8 right-[12%] -z-10 size-12 -rotate-12 text-white/70 sm:right-[16%] sm:size-16" />
        <span aria-hidden="true" className="absolute right-[38%] top-1/2 -z-10 size-2 rounded-full bg-white/90 sm:right-[40%]" />
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.24em] text-[#ad5939] uppercase"><Snowflake size={15} aria-hidden="true" /> Winter edit · Ưu đãi mùa đông</p>
            <h2 id="winter-sale-heading" className="mt-3 font-serif text-3xl leading-tight sm:text-4xl md:text-5xl">Ấm áp ngày lạnh,<br className="hidden sm:block" /> nhẹ giá mùa đông.</h2>
            <p className="mt-3 max-w-lg text-sm leading-6 text-[#526a74]">Dùng mã giảm giá <span className="rounded-md border border-[#9ebbc5] bg-white/60 px-2 py-0.5 font-semibold tracking-wide text-[#263e4a]">DONG5</span> cho các loại sản phẩm được áp dụng.</p>
          </div>
          <Link href="/san-pham?coupon=DONG5" className="inline-flex h-11 w-fit shrink-0 items-center gap-2 rounded-full bg-[#263e4a] px-5 text-sm font-semibold text-white shadow-md transition hover:bg-[#345363]">
            Xem sản phẩm áp dụng mã <ArrowDownRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
