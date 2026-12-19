# Lưu ảnh sản phẩm trên Vercel Blob

Endpoint quản trị `POST /api/admin/products/upload-image` lưu ảnh lên Vercel Blob và trả URL công khai để lưu cùng sản phẩm trong MySQL/TiDB. Ảnh sản phẩm là tài nguyên công khai nên Blob store phải được tạo với quyền truy cập **Public**.

## Thiết lập trên Vercel

1. Mở project trong Vercel, vào **Storage** và tạo một **Blob Store** với quyền truy cập **Public**.
2. Kết nối Blob Store với project MỘC Studio và áp dụng biến môi trường do Vercel cung cấp cho Production và Preview.
3. Redeploy project sau khi kết nối store.

Khi chạy `pnpm dev`, ảnh tải lên được lưu trong `public/uploads/products/` và không cần Vercel Blob. Thư mục này bị Git bỏ qua nên ảnh chỉ nằm trên máy hiện tại. Trên production, endpoint dùng Vercel Blob và yêu cầu `BLOB_READ_WRITE_TOKEN`; không commit token hoặc gửi token qua chat.

`pnpm run check:production` yêu cầu biến này có trong môi trường production. Endpoint upload trả HTTP 503 kèm hướng dẫn nếu token chưa được cấu hình.

## Giới hạn và kiểm tra

API chỉ nhận JPEG, PNG và WebP; nội dung tệp được kiểm tra chữ ký trước khi lưu. Giới hạn là 4 MB để phần multipart vẫn nằm dưới giới hạn request 4,5 MB của Vercel Functions. Ảnh local được phục vụ từ đường dẫn `/uploads/products/...`; ảnh production có URL Blob công khai và được lưu trong trường URL ảnh sản phẩm.

Trong trang quản trị sản phẩm, ảnh đại diện dùng cho trang bán hàng; có thể tải thêm ảnh thật riêng cho từng màu. Chức năng mặc thử gửi ảnh ứng với màu khách chọn cho dịch vụ AI. Nếu màu chưa có ảnh riêng, ảnh đại diện sẽ được dùng làm dự phòng.

Nếu upload production thất bại, kiểm tra Blob Store đã liên kết đúng project và token có quyền ghi, sau đó redeploy.
