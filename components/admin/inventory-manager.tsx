"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowDown, ArrowUp, ClipboardList, Package } from "lucide-react";
import { toast } from "sonner";
import { adjustStock } from "@/app/admin/ton-kho/actions";
import {
  Badge,
  Modal,
  normalizeSearch,
  primaryButtonClass,
  SearchInput,
  secondaryButtonClass,
} from "@/components/admin/admin-ui";
import { cn } from "@/lib/utils";

export type LowStockVariant = { id: string; sku: string; product_name: string; color_name: string; size_name: string; stock_quantity: number };
export type InventoryMovement = { id: number; sku: string; product_name: string; color_name: string; size_name: string; stock_before: number; stock_after: number; reason: string; created_at: string };

export function InventoryManager({ lowStock, movements, total, page, pageCount }: { lowStock: LowStockVariant[]; movements: InventoryMovement[]; total: number; page: number; pageCount: number }) {
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<LowStockVariant | null>(null);
  const [query, setQuery] = useState("");
  const normalizedQuery = normalizeSearch(query);
  const matchesQuery = (parts: string[]) => !normalizedQuery || normalizeSearch(parts.join(" ")).includes(normalizedQuery);
  const visibleLowStock = lowStock.filter((variant) => matchesQuery([variant.product_name, variant.sku, variant.color_name, variant.size_name]));

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target) return;
    const data = new FormData(event.currentTarget);
    const nextStock = Number(data.get("stock"));
    const reason = String(data.get("reason") ?? "");
    startTransition(async () => {
      const result = await adjustStock(target.id, nextStock, reason);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      setTarget(null);
    });
  }

  return <>
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-serif text-3xl text-[#4b5735] md:text-4xl">Theo dõi tồn kho</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-500">Theo dõi các biến thể còn tối đa 10 sản phẩm và lịch sử điều chỉnh tồn kho.</p>
      </div>
      <a href="/api/admin/reports?type=inventory" className={secondaryButtonClass}>Xuất tồn kho CSV</a>
    </header>

    <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <SearchInput value={query} onChange={setQuery} placeholder="Tìm sản phẩm, SKU, màu, size..." />
      {query.trim() && <p className="text-xs text-neutral-500">Đang lọc danh sách sản phẩm sắp hết hàng</p>}
    </div>

    <section className="mb-6 overflow-hidden rounded-xl border border-[#e9e6de] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eeeae2] bg-[#faf9f6] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-50 text-amber-700"><AlertTriangle size={17} /></span>
          <div>
            <h2 className="font-medium text-[#4b5735]">Sắp hết hàng</h2>
            <p className="text-xs text-neutral-500">Các biến thể có số lượng tồn từ 0 đến 10</p>
          </div>
        </div>
        <Badge className="bg-amber-50 font-medium text-amber-800">{visibleLowStock.length}{query.trim() ? ` / ${lowStock.length}` : ""} biến thể</Badge>
      </div>
      {visibleLowStock.length ? (
        <div className="divide-y divide-[#eeeae2]">
          {visibleLowStock.map((variant) => (
            <div key={variant.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
              <div className="min-w-0">
                <p className="truncate font-medium text-[#4b5735]">{variant.product_name}</p>
                <p className="mt-1 text-xs text-neutral-500">{variant.sku} <span className="px-1">·</span> {variant.color_name} / {variant.size_name}</p>
              </div>
              <Badge className={variant.stock_quantity === 0 ? "bg-red-50 font-medium text-red-700" : "bg-amber-50 font-medium text-amber-800"}>
                {variant.stock_quantity === 0 ? "Hết hàng" : `Còn ${variant.stock_quantity}`}
              </Badge>
              <button type="button" onClick={() => setTarget(variant)} className={secondaryButtonClass}>Điều chỉnh</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <Package size={28} className="text-neutral-300" />
          <p className="mt-3 font-medium text-[#4b5735]">{lowStock.length ? "Không tìm thấy sản phẩm" : "Tồn kho đang ổn định"}</p>
          <p className="mt-1 text-sm text-neutral-500">{lowStock.length ? "Thử tìm bằng tên sản phẩm, SKU, màu hoặc size khác." : "Không có biến thể nào sắp hết hàng."}</p>
        </div>
      )}
    </section>

    <section className="overflow-hidden rounded-xl border border-[#e9e6de] bg-white">
      <div className="flex items-center gap-3 border-b border-[#eeeae2] px-5 py-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f5f4ef] text-[#4b5735]"><ClipboardList size={17} /></span>
        <div>
          <h2 className="font-medium text-[#4b5735]">Lịch sử điều chỉnh tồn kho</h2>
          <p className="text-xs text-neutral-500">{total} lần điều chỉnh</p>
        </div>
      </div>
      {movements.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-[#faf9f6] text-xs text-neutral-500">
              <tr>
                <th className="px-5 py-3.5 font-medium">Thời gian</th>
                <th className="px-5 py-3.5 font-medium">Sản phẩm / SKU</th>
                <th className="px-5 py-3.5 font-medium">Thay đổi tồn</th>
                <th className="px-5 py-3.5 font-medium">Lý do</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eeeae2]">
              {movements.map((movement) => {
                const difference = movement.stock_after - movement.stock_before;
                return (
                  <tr key={movement.id} className="transition hover:bg-[#fcfbf8]">
                    <td className="whitespace-nowrap px-5 py-4 text-neutral-500">{movement.created_at}</td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-[#4b5735]">{movement.product_name}</p>
                      <p className="mt-1 text-xs text-neutral-500">{movement.sku} <span className="px-1">·</span> {movement.color_name} / {movement.size_name}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span className="text-neutral-500">{movement.stock_before} <span className="px-1">→</span> {movement.stock_after}</span>
                      <span className={cn("ml-2 inline-flex items-center gap-0.5 text-xs font-medium", difference > 0 ? "text-emerald-700" : difference < 0 ? "text-red-600" : "text-neutral-500")}>
                        {difference > 0 ? <ArrowUp size={13} /> : difference < 0 ? <ArrowDown size={13} /> : null}{difference > 0 ? "+" : ""}{difference}
                      </span>
                    </td>
                    <td className="max-w-xs px-5 py-4 text-neutral-600">{movement.reason}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="px-6 py-12 text-center text-sm text-neutral-500">Chưa có lịch sử điều chỉnh tồn kho.</div>
      )}
      {pageCount > 1 && (
        <nav aria-label="Phân trang lịch sử tồn kho" className="flex items-center justify-between border-t border-[#eeeae2] px-5 py-4 text-sm">
          <span className="text-neutral-500">Trang {page}/{pageCount} <span className="px-1">·</span> {total} lượt</span>
          <div className="flex gap-2">
            {page > 1 ? <Link className={secondaryButtonClass} href={`/admin/ton-kho?page=${page - 1}`}>Trước</Link> : <span className="inline-flex h-10 items-center rounded-lg border border-[#e2ded3] px-4 text-neutral-400">Trước</span>}
            {page < pageCount ? <Link className={secondaryButtonClass} href={`/admin/ton-kho?page=${page + 1}`}>Sau</Link> : <span className="inline-flex h-10 items-center rounded-lg border border-[#e2ded3] px-4 text-neutral-400">Sau</span>}
          </div>
        </nav>
      )}
    </section>

    <Modal open={target !== null} onClose={() => !pending && setTarget(null)} title={target ? `Điều chỉnh tồn: ${target.product_name}` : "Điều chỉnh tồn kho"} description={target ? `${target.sku} · hiện có ${target.stock_quantity} sản phẩm` : undefined} size="sm">
      {target && (
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-medium text-[#4b5735]">Tồn kho mới
            <input name="stock" type="number" required min="0" max="1000000" defaultValue={target.stock_quantity} className="mt-1.5 h-10 w-full rounded-lg border border-[#e2ded3] bg-white px-3 text-sm outline-none focus:border-[#4b5735] focus:ring-2 focus:ring-[#4b5735]/10" />
          </label>
          <label className="block text-sm font-medium text-[#4b5735]">Lý do
            <input name="reason" required maxLength={255} placeholder="Nhập kho, kiểm kê, hàng lỗi..." className="mt-1.5 h-10 w-full rounded-lg border border-[#e2ded3] bg-white px-3 text-sm outline-none placeholder:text-neutral-400 focus:border-[#4b5735] focus:ring-2 focus:ring-[#4b5735]/10" />
          </label>
          <div className="flex justify-end gap-2 border-t border-[#eeeae2] pt-4">
            <button type="button" onClick={() => setTarget(null)} className={secondaryButtonClass} disabled={pending}>Hủy</button>
            <button type="submit" className={primaryButtonClass} disabled={pending}>{pending ? "Đang lưu..." : "Lưu thay đổi"}</button>
          </div>
        </form>
      )}
    </Modal>
  </>;
}
