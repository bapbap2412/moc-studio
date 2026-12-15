import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-security";
import { getSession } from "@/lib/session";
import { consumeRateLimit, getClientAddress } from "@/lib/shared-rate-limit";
import { loadProductImageAsset } from "@/lib/try-on-image";
import { getTryOnCategory, isVirtualTryOnSupported } from "@/lib/virtual-try-on";
import { runFreeHuggingFaceTryOn } from "@/lib/free-try-on";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_REQUEST_BYTES = 4 * 1024 * 1024;
const MAX_PERSON_DATA_URL_LENGTH = 3_200_000;
const REPLICATE_IDM_VTON_VERSION =
  "0513734a452173b8173e907e3a59d19a36266e55b48528559432bd21c7d7e985";

const fallbackRequestTimes = new Map<string, number[]>();

function isFallbackRateLimited(address: string): boolean {
  const now = Date.now();
  const windowMs = 300_000;
  const recent = (fallbackRequestTimes.get(address) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= 10) {
    fallbackRequestTimes.set(address, recent);
    return true;
  }
  recent.push(now);
  fallbackRequestTimes.set(address, recent);
  if (fallbackRequestTimes.size > 2000) {
    const oldest = fallbackRequestTimes.keys().next().value;
    if (oldest) fallbackRequestTimes.delete(oldest);
  }
  return false;
}

async function checkTryOnRateLimit(request: Request) {
  const address = getClientAddress(request);
  try {
    return await consumeRateLimit({
      scope: "virtual-try-on",
      subject: address,
      limit: 10,
      windowSeconds: 300,
    });
  } catch {
    return {
      allowed: !isFallbackRateLimited(address),
      retryAfterSeconds: 300,
    };
  }
}

type ProviderResolution =
  | { provider: "huggingface" }
  | { provider: "fashn"; apiKey: string }
  | { provider: "replicate"; apiKey: string };

function resolveProvider(): ProviderResolution {
  const preferred = process.env.TRY_ON_PROVIDER?.trim().toLowerCase();
  const fashnKey = process.env.FASHN_API_KEY?.trim();
  const replicateKey = process.env.REPLICATE_API_TOKEN?.trim();

  if (preferred === "huggingface") return { provider: "huggingface" };
  if (preferred === "fashn" && fashnKey) return { provider: "fashn", apiKey: fashnKey };
  if (preferred === "replicate" && replicateKey) return { provider: "replicate", apiKey: replicateKey };

  if (fashnKey) return { provider: "fashn", apiKey: fashnKey };
  if (replicateKey) return { provider: "replicate", apiKey: replicateKey };
  return { provider: "huggingface" };
}

function isValidImageDataUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (value.length < 100 || value.length > MAX_PERSON_DATA_URL_LENGTH) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value);
}

async function downloadResultAsDataUrl(url: string, extraHeaders?: Record<string, string>): Promise<string> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") {
    throw new Error("URL kết quả không hợp lệ.");
  }
  const response = await fetch(parsed.toString(), {
    headers: extraHeaders,
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("Không tải được ảnh kết quả từ máy chủ AI.");
  }
  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
  if (!contentType.toLowerCase().startsWith("image/")) {
    throw new Error("Kết quả trả về không phải hình ảnh.");
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > 10 * 1024 * 1024) {
    throw new Error("Ảnh kết quả vượt quá dung lượng cho phép.");
  }
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để sử dụng chức năng mặc thử.", requiresLogin: true },
      { status: 401 },
    );
  }
  if (session.role !== "customer") {
    return NextResponse.json(
      { error: "Tài khoản quản trị không thể sử dụng chức năng mặc thử." },
      { status: 403 },
    );
  }

  const rate = await checkTryOnRateLimit(request);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Bạn đang thử đồ quá nhanh. Vui lòng đợi vài phút rồi thử lại." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "Ảnh gửi lên quá lớn." }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    const raw = await request.json();
    if (!raw || typeof raw !== "object") {
      return NextResponse.json({ error: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
    }
    body = raw as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Dữ liệu JSON không hợp lệ." }, { status: 400 });
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const colorId =
    body.colorId === null || body.colorId === undefined
      ? null
      : typeof body.colorId === "number" && Number.isInteger(body.colorId)
        ? body.colorId
        : null;
  const personImageDataUrl = body.personImageDataUrl;

  if (!slug || slug.length > 220) {
    return NextResponse.json({ error: "Thiếu thông tin sản phẩm." }, { status: 400 });
  }
  if (!isValidImageDataUrl(personImageDataUrl)) {
    return NextResponse.json(
      { error: "Ảnh người mặc không hợp lệ hoặc vượt quá dung lượng cho phép." },
      { status: 400 },
    );
  }

  const asset = await loadProductImageAsset(slug, colorId);
  if (!asset.ok) {
    return NextResponse.json({ error: asset.error }, { status: asset.status });
  }

  if (!isVirtualTryOnSupported(asset.product.productType)) {
    return NextResponse.json(
      { error: "Loại sản phẩm này chưa hỗ trợ mặc thử AI." },
      { status: 400 },
    );
  }

  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(asset.contentType)) {
    return NextResponse.json(
      { error: "Sản phẩm cần có ảnh chụp JPG, PNG hoặc WebP để mặc thử AI." },
      { status: 422 },
    );
  }

  const providerConfig = resolveProvider();
  const garmentDesc = `${asset.product.name}${asset.product.material ? `, ${asset.product.material}` : ""}`.slice(0, 200);

  if (providerConfig.provider === "huggingface") {
    try {
      const outputUrl = await runFreeHuggingFaceTryOn({
        personDataUrl: personImageDataUrl,
        garmentBytes: asset.bytes,
        garmentContentType: asset.contentType,
        garmentDescription: garmentDesc,
        productType: asset.product.productType,
      });
      const hfToken = process.env.HF_TOKEN?.trim();
      const imageUrl = await downloadResultAsDataUrl(
        outputUrl,
        hfToken ? { Authorization: `Bearer ${hfToken}` } : undefined,
      );
      return NextResponse.json({
        provider: "huggingface",
        status: "completed",
        imageUrl,
      });
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Không tạo được ảnh mặc thử miễn phí lúc này.",
        },
        { status: 502 },
      );
    }
  }

  const garmentDataUrl = `data:${asset.contentType};base64,${asset.bytes.toString("base64")}`;
  const category = getTryOnCategory(asset.product.productType);

  if (providerConfig.provider === "fashn") {
    try {
      const response = await fetch("https://api.fashn.ai/v1/run", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${providerConfig.apiKey}`,
        },
        body: JSON.stringify({
          model_name: process.env.FASHN_MODEL?.trim() || "tryon-v1.6",
          inputs: {
            model_image: personImageDataUrl,
            garment_image: garmentDataUrl,
            category: category.fashn,
          },
        }),
        signal: AbortSignal.timeout(20_000),
      });

      const payload = (await response.json().catch(() => null)) as {
        id?: string;
        error?: string | { message?: string };
      } | null;

      if (!response.ok || !payload?.id) {
        const message =
          typeof payload?.error === "string"
            ? payload.error
            : payload?.error?.message || "Không khởi tạo được tác vụ mặc thử FASHN AI.";
        return NextResponse.json({ error: message }, { status: 502 });
      }

      return NextResponse.json({
        provider: "fashn",
        predictionId: payload.id,
      });
    } catch {
      return NextResponse.json(
        { error: "Không thể kết nối tới dịch vụ FASHN AI. Vui lòng thử lại." },
        { status: 502 },
      );
    }
  }

  // Replicate IDM-VTON
  try {
    const response = await fetch("https://api.replicate.com/v1/predictions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${providerConfig.apiKey}`,
      },
      body: JSON.stringify({
        version: REPLICATE_IDM_VTON_VERSION,
        input: {
          human_img: personImageDataUrl,
          garm_img: garmentDataUrl,
          category: category.replicate,
          garment_des: garmentDesc,
          crop: true,
          steps: 30,
        },
      }),
      signal: AbortSignal.timeout(20_000),
    });

    const payload = (await response.json().catch(() => null)) as {
      id?: string;
      detail?: string;
    } | null;

    if (!response.ok || !payload?.id) {
      return NextResponse.json(
        { error: payload?.detail || "Không khởi tạo được tác vụ mặc thử Replicate." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      provider: "replicate",
      predictionId: payload.id,
    });
  } catch {
    return NextResponse.json(
      { error: "Không thể kết nối tới dịch vụ Replicate. Vui lòng thử lại." },
      { status: 502 },
    );
  }
}

export async function GET(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để sử dụng chức năng mặc thử.", requiresLogin: true },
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
  const provider = searchParams.get("provider")?.trim();
  const id = searchParams.get("id")?.trim() ?? "";

  if ((provider !== "fashn" && provider !== "replicate") || !/^[a-zA-Z0-9_-]{4,120}$/.test(id)) {
    return NextResponse.json({ error: "Tham số kiểm tra không hợp lệ." }, { status: 400 });
  }

  if (provider === "fashn") {
    const apiKey = process.env.FASHN_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json({ error: "FASHN_API_KEY chưa được cấu hình." }, { status: 503 });
    }

    try {
      const response = await fetch(`https://api.fashn.ai/v1/status/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      const payload = (await response.json().catch(() => null)) as {
        status?: string;
        output?: string[];
        error?: string | { message?: string } | null;
      } | null;

      if (!response.ok || !payload) {
        return NextResponse.json({ error: "Không kiểm tra được trạng thái từ FASHN AI." }, { status: 502 });
      }

      if (payload.status === "completed") {
        const outputUrl = payload.output?.[0];
        if (!outputUrl) {
          return NextResponse.json({ status: "failed", error: "AI không trả về ảnh kết quả." });
        }
        const imageUrl = await downloadResultAsDataUrl(outputUrl);
        return NextResponse.json({ status: "completed", imageUrl });
      }

      if (payload.status === "failed") {
        const errMsg =
          typeof payload.error === "string"
            ? payload.error
            : payload.error?.message || "AI xử lý ảnh thất bại. Hãy thử ảnh rõ toàn thân hơn.";
        return NextResponse.json({ status: "failed", error: errMsg });
      }

      return NextResponse.json({ status: "processing" });
    } catch {
      return NextResponse.json({ error: "Lỗi kết nối khi kiểm tra kết quả FASHN AI." }, { status: 502 });
    }
  }

  // Replicate status check
  const replicateKey = process.env.REPLICATE_API_TOKEN?.trim();
  if (!replicateKey) {
    return NextResponse.json({ error: "REPLICATE_API_TOKEN chưa được cấu hình." }, { status: 503 });
  }

  try {
    const response = await fetch(
      `https://api.replicate.com/v1/predictions/${encodeURIComponent(id)}`,
      {
        headers: { Authorization: `Bearer ${replicateKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      },
    );
    const payload = (await response.json().catch(() => null)) as {
      status?: string;
      output?: string | string[];
      error?: string | null;
    } | null;

    if (!response.ok || !payload) {
      return NextResponse.json({ error: "Không kiểm tra được trạng thái từ Replicate." }, { status: 502 });
    }

    if (payload.status === "succeeded") {
      const outputUrl = Array.isArray(payload.output) ? payload.output[0] : payload.output;
      if (!outputUrl) {
        return NextResponse.json({ status: "failed", error: "AI không trả về ảnh kết quả." });
      }
      const imageUrl = await downloadResultAsDataUrl(outputUrl);
      return NextResponse.json({ status: "completed", imageUrl });
    }

    if (payload.status === "failed" || payload.status === "canceled") {
      return NextResponse.json({
        status: "failed",
        error: payload.error || "AI xử lý ảnh thất bại. Hãy thử ảnh rõ sáng hơn.",
      });
    }

    return NextResponse.json({ status: "processing" });
  } catch {
    return NextResponse.json({ error: "Lỗi kết nối khi kiểm tra kết quả Replicate." }, { status: 502 });
  }
}
