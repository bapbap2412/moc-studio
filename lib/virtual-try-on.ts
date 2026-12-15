import type { ProductType } from "./product-types";

export const TRY_ON_SUPPORTED_TYPES = new Set<ProductType>([
  "shirt",
  "jacket",
  "dress",
  "skirt",
  "pants",
]);

export function isVirtualTryOnSupported(productType: ProductType): boolean {
  return TRY_ON_SUPPORTED_TYPES.has(productType);
}

export type TryOnCategoryInfo = {
  fashn: "tops" | "bottoms" | "one-pieces";
  replicate: "upper_body" | "lower_body" | "dresses";
  needsFullBody: boolean;
  label: string;
};

export function getTryOnCategory(productType: ProductType): TryOnCategoryInfo {
  switch (productType) {
    case "dress":
      return {
        fashn: "one-pieces",
        replicate: "dresses",
        needsFullBody: true,
        label: "Đầm / Váy liền",
      };
    case "pants":
    case "skirt":
      return {
        fashn: "bottoms",
        replicate: "lower_body",
        needsFullBody: true,
        label: productType === "skirt" ? "Chân váy" : "Quần",
      };
    case "jacket":
    case "shirt":
    default:
      return {
        fashn: "tops",
        replicate: "upper_body",
        needsFullBody: false,
        label: productType === "jacket" ? "Áo khoác" : "Áo",
      };
  }
}

export function getTryOnGuideHint(productType: ProductType): string {
  const category = getTryOnCategory(productType);
  if (category.needsFullBody) {
    return "Đứng thẳng, lùi cách camera 2–2.5m để thấy rõ từ đầu đến đầu gối/chân.";
  }
  return "Đứng thẳng, lùi cách camera 1.5–2m để thấy rõ từ đầu đến hông.";
}

export type PoseLandmark = {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
};

export type PoseFramingStatus = {
  ready: boolean;
  hint: string;
};

function isVisibleInFrame(lm: PoseLandmark | undefined, minVis = 0.45): boolean {
  if (!lm) return false;
  const vis = lm.visibility ?? 1;
  return vis >= minVis && lm.x >= 0.04 && lm.x <= 0.96 && lm.y >= 0.04 && lm.y <= 0.96;
}

export function evaluatePoseFraming(
  landmarks: PoseLandmark[] | undefined,
  productType: ProductType,
): PoseFramingStatus {
  if (!landmarks || landmarks.length < 27) {
    return {
      ready: false,
      hint: getTryOnGuideHint(productType),
    };
  }

  const lShoulder = landmarks[11];
  const rShoulder = landmarks[12];
  const lHip = landmarks[23];
  const rHip = landmarks[24];
  const lKnee = landmarks[25];
  const rKnee = landmarks[26];

  const hasShoulders = isVisibleInFrame(lShoulder) && isVisibleInFrame(rShoulder);
  const hasHips = isVisibleInFrame(lHip, 0.35) && isVisibleInFrame(rHip, 0.35);
  const hasKnees = isVisibleInFrame(lKnee, 0.3) && isVisibleInFrame(rKnee, 0.3);

  if (!hasShoulders) {
    return {
      ready: false,
      hint: "Hãy đưa cả hai vai vào giữa khung hình.",
    };
  }

  if (!hasHips) {
    return {
      ready: false,
      hint: "Lùi lại thêm một chút để thấy rõ phần hông.",
    };
  }

  const category = getTryOnCategory(productType);
  if (category.needsFullBody && !hasKnees) {
    return {
      ready: false,
      hint: "Lùi xa hơn chút nữa để thấy tới đầu gối khi thử quần/váy.",
    };
  }

  return {
    ready: true,
    hint: "Tư thế chuẩn — sẵn sàng chụp!",
  };
}
