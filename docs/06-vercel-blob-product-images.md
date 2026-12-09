# Lưu ảnh sản phẩm trên Vercel Blob

Endpoint quản trị `POST /api/admin/products/upload-image` lưu ảnh lên Vercel Blob và trả URL công khai để lưu cùng sản phẩm trong MySQL/TiDB. Ảnh sản phẩm là tài nguyên công khai nên Blob store phải được tạo với quyền truy cập **Public**.

## Thiết lập trên Vercel

1. Mở project trong Vercel, vào **Storage** và tạo một **Blob Store** với quyền truy cập **Public**.
2. Kết nối Blob Store với project MỘC Studio và áp dụng biến môi trường do Vercel cung cấp cho Production và Preview.
3. Redeploy project sau khi kết nối store.

Để chạy upload từ máy local, thêm `BLOB_READ_WRITE_TOKEN` của store vào `.env.local`. Không commit token hoặc gửi token qua chat. Khi phát triển bằng Vercel CLI với project đã liên kết, có thể lấy biến môi trường bằng `vercel env pull .env.local`.

`pnpm run check:production` yêu cầu biến này có trong môi trường production. Endpoint upload trả HTTP 503 kèm hướng dẫn nếu token chưa được cấu hình. Workspace này không thể đọc Environment Variables trong project Vercel; hãy chạy preflight trong môi trường đã pull đúng biến để xác nhận cấu hình.

## Giới hạn và kiểm tra

API chỉ nhận JPEG, PNG và WebP; nội dung tệp được kiểm tra chữ ký trước khi tải lên. Giới hạn là 4 MB để phần multipart vẫn nằm dưới giới hạn request 4,5 MB của Vercel Functions. Ảnh đã tải lên có URL Blob công khai và được lưu trong trường URL ảnh sản phẩm.

Nếu API trả về lỗi chưa lưu được ảnh, kiểm tra Blob Store đã liên kết đúng project và token có quyền ghi, sau đó redeploy.
