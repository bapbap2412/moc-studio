import type { RowDataPacket } from "mysql2/promise";
import { Star } from "lucide-react";
import Link from "next/link";
import pool from "@/lib/db";
import { getSession } from "@/lib/session";
import { ReviewForm } from "@/components/product/review-form";
import { getStoreSettings } from "@/lib/store-settings";
import { containsBannedReviewTerm, getBannedReviewTerms } from "@/lib/review-filter";

type ReviewRow = RowDataPacket & { rating: number; comment: string | null; admin_reply: string | null; full_name: string; created_at: string };

export async function ReviewsList({ productId, slug }: { productId: string; slug: string }) {
  const session = await getSession();
  let rows: ReviewRow[] = [];
  let eligible = false;
  let bannedTerms: string[] = [];
  try {
    const settings = await getStoreSettings();
    bannedTerms = getBannedReviewTerms(settings.bannedReviewWords);
    const [reviewRows] = await pool.execute<ReviewRow[]>(
      `SELECT r.rating, r.comment, r.admin_reply, u.full_name, DATE_FORMAT(r.created_at, '%d/%m/%Y') AS created_at
       FROM reviews r JOIN users u ON u.id = r.user_id
       WHERE r.product_id = ? AND r.is_visible = 1 ORDER BY r.created_at DESC LIMIT 50`,
      [productId],
    );
    rows = reviewRows.filter((review) => !review.comment || !containsBannedReviewTerm(review.comment, bannedTerms));
    if (session?.role === "customer") {
      const [orders] = await pool.execute<RowDataPacket[]>(
        `SELECT 1 FROM order_items oi JOIN product_variants pv ON pv.id = oi.variant_id
         JOIN orders o ON o.id = oi.order_id
         WHERE pv.product_id = ? AND o.user_id = ? AND o.status = 'completed' LIMIT 1`,
        [productId, session.userId],
      );
      eligible = orders.length > 0;
    }
  } catch (error) {
    if (process.env.NODE_ENV === "production") throw error;
    console.warn("Product reviews are unavailable in development without a database connection.");
  }
  const averageRating = rows.length ? rows.reduce((sum, review) => sum + Number(review.rating), 0) / rows.length : 0;

  return (
    <section aria-labelledby="reviews-heading" className="mt-16 border-t border-border pt-9 sm:mt-20 sm:pt-12">
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">Khách hàng chia sẻ</p>
          <h2 id="reviews-heading" className="mt-2 font-serif text-3xl sm:text-4xl">Đánh giá sản phẩm <span className="align-middle font-sans text-sm font-normal text-muted-foreground">({rows.length})</span></h2>
        </div>
        {rows.length > 0 && <div className="flex items-center gap-3 rounded-full border border-border bg-card px-4 py-2.5">
          <div className="flex" aria-label={`Điểm trung bình ${averageRating.toFixed(1)} trên 5 sao`}>{[1, 2, 3, 4, 5].map((star) => <Star key={star} className={`size-4 ${star <= Math.round(averageRating) ? 'fill-accent text-accent' : 'text-muted-foreground/30'}`} />)}</div>
          <span className="text-sm font-medium">{averageRating.toFixed(1)}</span>
          <span className="text-xs text-muted-foreground">{rows.length} đánh giá</span>
        </div>}
      </div>
      {eligible && <ReviewForm productId={productId} slug={slug} />}
      {!session && <p className="mt-5 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground"><Link className="font-medium text-foreground underline underline-offset-4" href={`/dang-nhap?returnTo=${encodeURIComponent(`/san-pham/${slug}`)}`}>Đăng nhập</Link> để gửi đánh giá sau khi nhận hàng.</p>}
      {session?.role === "customer" && !eligible && <p className="mt-5 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">Đánh giá được mở cho tài khoản đã nhận sản phẩm.</p>}
      {!rows.length ? <div className="mt-6 rounded-2xl border border-dashed border-border px-5 py-10 text-center"><p className="font-serif text-xl">Chưa có đánh giá nào</p><p className="mt-1 text-sm text-muted-foreground">Hãy là người đầu tiên chia sẻ cảm nhận về sản phẩm.</p></div> : (
        <ul className="mt-6 grid gap-3 sm:gap-4">
          {rows.map((review, index) => <li key={`${review.full_name}-${index}`} className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-accent/40 sm:p-6">
            <div className="flex items-start gap-4">
              <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full border border-accent/20 bg-accent/10 font-serif text-lg text-accent">{review.full_name.trim().charAt(0).toLocaleUpperCase("vi-VN") || "K"}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="text-sm font-semibold">{review.full_name}</span>
                  <span className="text-xs text-muted-foreground">{review.created_at}</span>
                </div>
                <div className="mt-2 flex" aria-label={`${review.rating} trên 5 sao`}>{[1, 2, 3, 4, 5].map((star) => <Star key={star} className={`size-4 ${star <= review.rating ? 'fill-accent text-accent' : 'text-muted-foreground/30'}`} />)}</div>
                {review.comment && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{review.comment}</p>}
                {review.admin_reply && <div className="mt-4 rounded-xl bg-muted/60 px-4 py-3"><p className="text-xs font-semibold">Phản hồi từ cửa hàng</p><p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{review.admin_reply}</p></div>}
              </div>
            </div>
          </li>)}
        </ul>
      )}
    </section>
  );
}
