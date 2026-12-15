import { Client, handle_file } from "@gradio/client";
import type { ProductType } from "./product-types";

type FreeTryOnModel = "idm-vton" | "oot-diffusion";

export function getFreeTryOnModelOrder(productType: ProductType): FreeTryOnModel[] {
  if (productType === "skirt") return ["idm-vton"];
  if (productType === "shirt" || productType === "jacket") {
    return ["idm-vton", "oot-diffusion"];
  }
  if (productType === "dress") return ["oot-diffusion", "idm-vton"];
  return ["oot-diffusion"];
}

function getHuggingFaceToken(): `hf_${string}` | undefined {
  const token = process.env.HF_TOKEN?.trim();
  return token && token.startsWith("hf_") ? (token as `hf_${string}`) : undefined;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, base64] = dataUrl.split(",", 2);
  const mime = meta?.match(/data:([^;]+)/i)?.[1] || "image/jpeg";
  return new Blob([Buffer.from(base64 ?? "", "base64")], { type: mime });
}

function extractGradioImageUrl(data: unknown): string | null {
  if (!Array.isArray(data) || data.length === 0) return null;

  const inspectItem = (item: unknown): string | null => {
    if (typeof item === "string" && /^https:\/\//i.test(item)) return item;
    if (!item || typeof item !== "object") return null;
    const obj = item as Record<string, unknown>;
    if (typeof obj.url === "string" && /^https:\/\//i.test(obj.url)) return obj.url;
    if (obj.image) {
      const nested = inspectItem(obj.image);
      if (nested) return nested;
    }
    return null;
  };

  const first = data[0];
  if (Array.isArray(first)) {
    for (const entry of first) {
      const url = inspectItem(entry);
      if (url) return url;
    }
  }
  return inspectItem(first);
}

async function runIdmVtonSpace(params: {
  personBlob: Blob;
  garmentBlob: Blob;
  garmentDescription: string;
}): Promise<string> {
  const token = getHuggingFaceToken();
  const client = await Client.connect("yisol/IDM-VTON", token ? { token } : undefined);
  try {
    const result = await client.predict("/tryon", {
      dict: {
        background: handle_file(params.personBlob),
        layers: [],
        composite: null,
      },
      garm_img: handle_file(params.garmentBlob),
      garment_des: params.garmentDescription,
      is_checked: true,
      is_checked_crop: true,
      denoise_steps: 25,
      seed: 42,
    });
    const url = extractGradioImageUrl(result.data);
    if (!url) throw new Error("IDM-VTON không trả về ảnh kết quả.");
    return url;
  } finally {
    client.close();
  }
}

async function runOotDiffusionSpace(params: {
  personBlob: Blob;
  garmentBlob: Blob;
  productType: ProductType;
}): Promise<string> {
  const token = getHuggingFaceToken();
  const client = await Client.connect("levihsu/OOTDiffusion", token ? { token } : undefined);
  try {
    if (params.productType === "shirt" || params.productType === "jacket") {
      const result = await client.predict("/process_hd", {
        vton_img: handle_file(params.personBlob),
        garm_img: handle_file(params.garmentBlob),
        n_samples: 1,
        n_steps: 20,
        image_scale: 2,
        seed: -1,
      });
      const url = extractGradioImageUrl(result.data);
      if (!url) throw new Error("OOTDiffusion không trả về ảnh kết quả.");
      return url;
    }

    const category =
      params.productType === "dress" ? "Dress" : "Lower-body";
    const result = await client.predict("/process_dc", {
      vton_img: handle_file(params.personBlob),
      garm_img: handle_file(params.garmentBlob),
      category,
      n_samples: 1,
      n_steps: 20,
      image_scale: 2,
      seed: -1,
    });
    const url = extractGradioImageUrl(result.data);
    if (!url) throw new Error("OOTDiffusion không trả về ảnh kết quả.");
    return url;
  } finally {
    client.close();
  }
}

function summarizeSpaceError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  if (/quota|ZeroGPU|exceeded/i.test(raw)) {
    return "GPU miễn phí trên Hugging Face đang hết lượt tạm thời cho IP này. Bạn hãy đợi vài phút thử lại hoặc thêm HF_TOKEN miễn phí từ huggingface.co vào .env.local.";
  }
  if (/queue|busy|timeout|503|504|metadata/i.test(raw)) {
    return "Máy chủ AI miễn phí trên Hugging Face đang quá tải hoặc đang khởi động lại. Vui lòng thử lại sau ít phút.";
  }
  return "Không tạo được ảnh mặc thử từ dịch vụ miễn phí lúc này. Vui lòng thử lại sau.";
}

export async function runFreeHuggingFaceTryOn(params: {
  personDataUrl: string;
  garmentBytes: Buffer;
  garmentContentType: string;
  garmentDescription: string;
  productType: ProductType;
}): Promise<string> {
  const personBlob = dataUrlToBlob(params.personDataUrl);
  const garmentBlob = new Blob([new Uint8Array(params.garmentBytes)], {
    type: params.garmentContentType,
  });

  const attemptsByModel: Record<FreeTryOnModel, () => Promise<string>> = {
    "idm-vton": () =>
      runIdmVtonSpace({
        personBlob,
        garmentBlob,
        garmentDescription:
          params.productType === "skirt"
            ? `A skirt, not pants or trousers. ${params.garmentDescription}`.slice(0, 200)
            : params.garmentDescription,
      }),
    "oot-diffusion": () =>
      runOotDiffusionSpace({
        personBlob,
        garmentBlob,
        productType: params.productType,
      }),
  };
  const attempts = getFreeTryOnModelOrder(params.productType).map((model) => attemptsByModel[model]);

  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(summarizeSpaceError(lastError));
}
