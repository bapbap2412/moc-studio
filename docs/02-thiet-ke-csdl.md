# 02 — Thiết kế cơ sở dữ liệu MySQL và TiDB

Ứng dụng dùng giao thức MySQL qua `mysql2/promise` trong `lib/db.ts`. Schema dùng InnoDB, `utf8mb4`, UUID dạng `CHAR(36)` để tương thích với `randomUUID()` của Node.js, và `DATETIME` cho mốc thời gian. Hướng dẫn cấu hình và migration dành riêng cho TiDB Cloud nằm trong [docs/07-tidb-cloud.md](07-tidb-cloud.md).

## Cài đặt database mới

Yêu cầu MySQL 8.0.16 trở lên, MariaDB 10.3 trở lên, hoặc TiDB 8.5 trở lên để có khóa ngoại ổn định và thực thi đầy đủ các `CHECK` constraints. Với TiDB, bật biến `tidb_enable_check_constraint` theo hướng dẫn [TiDB Cloud](07-tidb-cloud.md). Tạo database bằng MySQL client hoặc phpMyAdmin:

```sql
CREATE DATABASE moc_studio
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'moc_studio'@'localhost' IDENTIFIED BY 'replace-with-a-strong-password';
GRANT SELECT, INSERT, UPDATE, DELETE ON moc_studio.* TO 'moc_studio'@'localhost';
```

Run the schema and migrations with a database owner account; use the restricted `moc_studio` account for the application.

Chọn `moc_studio`, rồi chạy các file SQL đúng thứ tự, mỗi file một lần:

1. `scripts/001_create_schema.sql` — tạo bảng và dữ liệu danh mục/màu/size cơ bản.
2. `scripts/002_add_children_category.sql` — thêm danh mục Trẻ em.
3. `scripts/003_add_product_type.sql` — thêm và phân loại `product_type`.
4. `scripts/004_refine_accessory_product_types.sql` — phân loại chi tiết phụ kiện.
5. `scripts/005_make_address_district_optional.sql` — cho phép bỏ cấp quận/huyện.
6. `scripts/006_add_product_is_new.sql` — thêm cờ sản phẩm mới.
7. `scripts/007_reduce_product_prices.sql` — giảm giá gốc, giá khuyến mãi và giá ghi đè của biến thể xuống 1/10; giữ nguyên giá các đơn đã đặt.
8. `scripts/008_allow_sepay_payment_method.sql` — mở rộng cột phương thức thanh toán cho SePay.
9. `scripts/009_validate_integrity.sql` — kiểm tra dữ liệu cũ trước khi bật ràng buộc mới; xử lý các dòng vi phạm để mọi bộ đếm bằng 0.
10. `scripts/010_enforce_integrity.sql` — thêm CHECK, khóa duy nhất và quan hệ màu sắc sản phẩm bằng khóa ngoại; TiDB cần bật CHECK bằng bước 010a trước đó.
11. `scripts/011_add_user_active_status.sql` — thêm cờ khóa tài khoản; tài khoản cũ mặc định vẫn hoạt động.
12. `scripts/012_mysql57_integrity_triggers.sql` — phương án tương thích MySQL 5.7 để chặn dữ liệu sai theo từng dòng bằng trigger; chỉ dùng khi không thể nâng cấp máy chủ.
13. `scripts/013_add_review_visibility.sql` — thêm trạng thái hiển thị và CHECK constraint cho đánh giá.
14. `scripts/014_create_store_settings.sql` — tạo bảng cài đặt cửa hàng và các giá trị cấu hình ban đầu.
15. `scripts/015_admin_operations.sql` — thêm phản hồi quản trị viên cho đánh giá, lịch sử điều chỉnh kho và nhật ký thao tác quản trị.
16. `scripts/016_add_product_size_guides.sql` — thêm bảng số đo tư vấn riêng cho từng sản phẩm.
17. `scripts/017_password_reset_loyalty.sql` — tạo token đặt lại mật khẩu, sổ điểm thành viên và voucher cá nhân.
18. `scripts/018_repair_store_settings_text.sql` — khôi phục tiếng Việt cho mô tả, địa chỉ và chính sách cửa hàng nếu dữ liệu đã bị thay dấu bởi `?`.
19. `scripts/019_populate_apparel_size_guides.sql` — điền bảng tư vấn chiều cao, cân nặng và vòng đo cho sản phẩm quần áo người lớn đang chưa có dữ liệu; giữ nguyên bảng size đã nhập thủ công.
20. `scripts/020_add_customer_birthdays.sql` — thêm ngày sinh tùy chọn cho khách hàng để cấp voucher sinh nhật.
21. `scripts/021_order_tracking_and_customer_requests.sql` — tạo lịch sử trạng thái đơn, sổ yêu cầu hủy/đổi trả và ghi nhận trạng thái hiện tại cho các đơn cũ.
22. `scripts/022_populate_children_size_guides.sql` — nạp khoảng chiều cao/cân nặng ước lượng theo nhãn size cho sản phẩm quần áo trẻ em chưa có hướng dẫn; chưa xác minh theo số đo sản phẩm hoặc nhà cung cấp và cần cửa hàng đối chiếu trước khi xem là chính xác.

Không chạy các migration `002`–`006`, `008`, `010`, `010a`, `011` hoặc `012` lặp lại trên cùng database. Chúng là migration một lần, không tự ghi nhận lịch sử đã chạy. Migration `007` tự ghi nhận trong `schema_migrations` và có thể chạy lại an toàn. Chạy migration `009` trước `010` hoặc `012`; nếu dữ liệu hiện có vi phạm, xử lý các dòng đó rồi chạy lại bước kiểm tra. Dùng `010` trên MySQL 8.0.16+/MariaDB 10.3+. Với TiDB 8.5+, chạy `010a_tidb_enable_check_constraints.sql` sau `009`, rồi chạy `010`; bỏ qua `012` vì TiDB không hỗ trợ trigger. Với MySQL 5.7, dùng `009`, `011` nếu thiếu `users.is_active`, rồi `012` (bỏ qua `010`).

Chạy migration `015` sau `013` và `014`; chạy migration `016` sau `015`; chạy migration `017` sau `016`; chạy migration `018` sau `017`; chạy migration `019` sau `018` để nạp bảng size người lớn; chạy migration `020` sau `019`; chạy migration `021` sau `020`; chạy migration `022` sau `021` để nạp bảng size trẻ em. Các migration `013`–`022` cũng là migration một lần.

Các trang quản trị, server actions và API tải ảnh kiểm tra lại `role` cùng `is_active` trong database ở mỗi request quản trị. Để khóa tài khoản, đặt `users.is_active = 0`; đặt lại `1` để mở khóa. Các session admin hiện có mất quyền ngay khi thay đổi này được commit.

Tạo `.env.local` từ `.env.example`, đặt tài khoản database có quyền tối thiểu trên database này và tạo `SESSION_SECRET` ngẫu nhiên dài ít nhất 32 ký tự. Không dùng tài khoản `root` trong môi trường triển khai.

Trước khi go-live, cấu hình các biến production trong secret manager của máy chủ triển khai, tạo ít nhất một tài khoản admin đang hoạt động, cài HTTPS và chạy toàn bộ migration theo thứ tự ở trên (bao gồm `019`, `021`, `022`). Chạy `pnpm run check:database` để xác minh phiên bản engine, TLS, CHECK/FK, grants và dữ liệu schema; chạy `pnpm run check:production` để kiểm tra thêm HTTPS, VNPay production và các biến vận hành. Các lệnh đọc `.env.local` khi chạy local và không in giá trị secret.

Để bật trợ lý AI tư vấn size, tạo API key trong [Google AI Studio](https://aistudio.google.com/apikey), đặt `GEMINI_API_KEY` trong `.env.local` và khởi động lại ứng dụng. Có thể đặt `GEMINI_MODEL` để chọn model; mặc định là `gemini-3.5-flash-lite`. Mức miễn phí/hạn mức tùy theo điều kiện tài khoản và chính sách hiện hành của Google. Không đặt key trong biến `NEXT_PUBLIC_*`, không đưa key vào mã nguồn/commit. Nội dung tin nhắn khách gửi cùng thông tin sản phẩm cần thiết sẽ được gửi tới Google Gemini để tạo câu trả lời.

Để tạo tài khoản quản trị, khai báo `ADMIN_EMAIL` và `ADMIN_PASSWORD` (ít nhất 12 ký tự) trong `.env.local`, sau đó chạy:

```sh
pnpm exec tsx scripts/create-admin.ts
```

Để bật email đặt lại mật khẩu và thông báo đơn hàng, cấu hình `RESEND_API_KEY`, `EMAIL_FROM` (địa chỉ gửi đã xác minh với Resend) và `SITE_URL`. Link đặt lại có hiệu lực 30 phút; token chỉ lưu dưới dạng SHA-256 trong database. Email đơn hàng được gửi khi khách đặt đơn, cửa hàng đổi trạng thái đơn hoặc cổng thanh toán xác nhận thanh toán. Sau khi chạy migration `017`, điểm được cấp cho đơn đã giao và thanh toán đủ, theo mức 1 điểm/1.000₫; đơn tạo ngày 15 mỗi tháng nhận gấp đôi điểm. Điểm hết hạn sau 365 ngày và hạng được tính lại khi khách mở tài khoản hoặc có giao dịch điểm. Voucher lên hạng là mã cá nhân, dùng một lần và hết hạn sau 30 ngày. Sau migration `020`, khách có thể khai báo ngày sinh; voucher sinh nhật theo hạng được tự cấp một lần mỗi năm khi khách mở tài khoản trong tháng sinh nhật và hiển thị tại mục thành viên. Sau migration `021`, khách có thể xem chi tiết/lịch sử đơn và gửi yêu cầu hủy hoặc đổi trả; quản trị viên xử lý trong trang Yêu cầu đơn hàng. Migration `022` bổ sung dải chiều cao/cân nặng tham khảo theo cỡ trẻ em, không dùng bảng size người lớn.

## Bảng dữ liệu

```mermaid
erDiagram
  users ||--o{ addresses : owns
  users ||--o{ orders : places
  users ||--o{ reviews : writes
  users ||--o{ wishlists : saves
  categories ||--o{ categories : contains
  categories ||--o{ products : classifies
  products ||--o{ product_images : has
  products ||--o{ product_variants : has
  products ||--o{ reviews : receives
  products ||--o{ wishlists : saved_in
  colors ||--o{ product_variants : colors
  sizes ||--o{ product_variants : sizes
  product_variants ||--o{ order_items : snapshot
  orders ||--o{ order_items : contains
  coupons ||--o{ orders : discounts
```

- `users`, `addresses`: tài khoản, thông tin giao hàng đã lưu.
- `categories`: danh mục phân cấp; `products`: sản phẩm và trạng thái bán.
- `colors`, `sizes`, `product_variants`: tổ hợp SKU và tồn kho.
- `product_images`: ảnh sản phẩm, có thể gắn màu.
- `orders`, `order_items`: đơn hàng và snapshot tên/màu/size/giá tại thời điểm mua.
- `coupons`, `reviews`, `wishlists`: bảng phục vụ các chức năng tương ứng.
- `carts`, `cart_items`: giỏ của tài khoản đồng bộ với database; giỏ khách được giữ trên trình duyệt và gộp khi đăng nhập.

Giá lưu bằng số nguyên VND. UUID lưu thành chuỗi 36 ký tự. Các `CHECK` constraints được bật trong migration `010`; production preflight kiểm tra phiên bản máy chủ và các constraint bắt buộc. Tổng đơn so với tổng các dòng hàng, giới hạn coupon đồng thời và đồng bộ tồn kho vẫn cần transaction ở server vì đây là quy tắc tổng hợp nhiều dòng/bảng.

## Database cũ

Không chạy schema MySQL trên PostgreSQL hoặc ngược lại. Chuyển dữ liệu từ một database PostgreSQL cũ cần quy trình export, ánh xạ kiểu dữ liệu và import riêng; các script ở đây chỉ tạo/cập nhật schema MySQL.
