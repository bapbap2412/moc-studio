import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { loadProductImageAsset } from "@/lib/try-on-image";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để sử dụng chức năng mặc thử." },
      { status: 401 },
    );
  }
  if (session.role !== "customer") {
    return NextResponse.json(
      { error: "Tài khoản quản trị không thể sử dụng chức năng mặc thử." },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug")?.trim() ?? "";
  const rawColorId = searchParams.get("colorId");
  const colorId = rawColorId ? Number(rawColorId) : null;

  if (!slug || slug.length > 220) {
    return NextResponse.json({ error: "Thiếu thông tin sản phẩm." }, { status: 400 });
  }

  const asset = await loadProductImageAsset(slug, Number.isInteger(colorId) ? colorId : null);
  if (!asset.ok) {
    return NextResponse.json({ error: asset.error }, { status: asset.status });
  }

  return new NextResponse(new Uint8Array(asset.bytes), {
    status: 200,
    headers: {
      "Content-Type": asset.contentType,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
