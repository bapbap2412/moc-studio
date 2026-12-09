import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getCurrentAdminSession } from "@/lib/admin-server";

export const runtime = "nodejs";

// Vercel Functions limit server upload request bodies to 4.5 MB; leave room for multipart framing.
const MAX_FILE_SIZE = 4 * 1024 * 1024;
const ALLOWED_TYPES = {
  "image/jpeg": { extension: "jpg", signature: (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  "image/png": { extension: "png", signature: (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 },
  "image/webp": { extension: "webp", signature: (bytes: Uint8Array) => String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP" },
} as const;

export async function POST(request: Request) {
  const session = await getSession();
  if (!(await getCurrentAdminSession(session))) {
    return NextResponse.json({ error: "Bạn cần đăng nhập bằng tài khoản quản trị." }, { status: 403 });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
    return NextResponse.json(
      { error: "Vercel Blob chưa được cấu hình. Hãy đặt BLOB_READ_WRITE_TOKEN rồi thử lại." },
      { status: 503 },
    );
  }

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("image");
  } catch {
    return NextResponse.json({ error: "Dữ liệu tải lên không hợp lệ." }, { status: 400 });
  }

  if (!file || typeof file === "string" || file.size === 0) {
    return NextResponse.json({ error: "Vui lòng chọn một ảnh." }, { status: 400 });
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Ảnh vượt quá dung lượng tối đa 4 MB." }, { status: 413 });
  }

  const format = ALLOWED_TYPES[file.type as keyof typeof ALLOWED_TYPES];
  if (!format) {
    return NextResponse.json({ error: "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP." }, { status: 415 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!format.signature(buffer)) {
    return NextResponse.json({ error: "Nội dung tệp không khớp với định dạng ảnh đã chọn." }, { status: 415 });
  }

  try {
    const blob = await put(`products/${randomUUID()}.${format.extension}`, buffer, {
      access: "public",
      addRandomSuffix: true,
      contentType: file.type,
    });

    return NextResponse.json({ url: blob.url });
  } catch (error) {
    console.error("Product image upload failed:", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json(
      { error: "Chưa lưu được ảnh. Hãy kiểm tra cấu hình Vercel Blob rồi thử lại." },
      { status: 503 },
    );
  }
}
