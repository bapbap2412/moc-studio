"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Camera,
  Check,
  Download,
  FlipHorizontal,
  Loader2,
  RefreshCw,
  Sparkles,
  SwitchCamera,
  Timer,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { effectivePrice, type Product } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  evaluatePoseFraming,
  getTryOnCategory,
  getTryOnGuideHint,
  type PoseFramingStatus,
  type PoseLandmark,
} from "@/lib/virtual-try-on";

const MEDIAPIPE_WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

type PoseLandmarkerInstance = {
  detectForVideo: (video: HTMLVideoElement, timestamp: number) => { landmarks: PoseLandmark[][] };
  close: () => void;
};

type VirtualTryOnModalProps = {
  open: boolean;
  onClose: () => void;
  product: Product;
  selectedColorId: number | null;
  selectedSizeId: number | null;
  onColorChange: (colorId: number) => void;
  onSizeChange: (sizeId: number) => void;
  onAddToCart: () => Promise<void>;
  addedToCart: boolean;
  cartError: string;
};

function compressImageToJpegDataUrl(source: HTMLVideoElement | HTMLImageElement, mirrored: boolean): string {
  const naturalW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const naturalH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const maxW = 768;
  const maxH = 1024;
  const ratio = Math.min(1, maxW / Math.max(1, naturalW), maxH / Math.max(1, naturalH));
  const width = Math.max(1, Math.round(naturalW * ratio));
  const height = Math.max(1, Math.round(naturalH * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  if (mirrored) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.88);
}

export function VirtualTryOnModal({
  open,
  onClose,
  product,
  selectedColorId,
  selectedSizeId,
  onColorChange,
  onSizeChange,
  onAddToCart,
  addedToCart,
  cartError,
}: VirtualTryOnModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarkerInstance | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastPoseTsRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);

  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [mirrored, setMirrored] = useState(true);
  const [cameraStatus, setCameraStatus] = useState<"idle" | "starting" | "ready" | "error">("idle");
  const [cameraError, setCameraError] = useState("");
  const [countdown, setCountdown] = useState<number | null>(null);

  const [framing, setFraming] = useState<PoseFramingStatus>(() => ({
    ready: false,
    hint: getTryOnGuideHint(product.productType),
  }));

  const [personDataUrl, setPersonDataUrl] = useState<string | null>(null);
  const [resultDataUrl, setResultDataUrl] = useState<string | null>(null);
  const [compareSplit, setCompareSplit] = useState(50);
  const [viewMode, setViewMode] = useState<"result" | "compare">("result");

  const [generating, setGenerating] = useState(false);
  const [generateStatusText, setGenerateStatusText] = useState("");
  const [generateError, setGenerateError] = useState("");
  const [addingToCart, setAddingToCart] = useState(false);

  const categoryInfo = useMemo(() => getTryOnCategory(product.productType), [product.productType]);
  const selectedColor = useMemo(
    () => product.colorOptions.find((c) => c.id === selectedColorId),
    [product.colorOptions, selectedColorId],
  );
  const selectedVariant = useMemo(
    () =>
      selectedSizeId
        ? product.variants.find((v) => v.colorId === selectedColorId && v.sizeId === selectedSizeId)
        : undefined,
    [product.variants, selectedColorId, selectedSizeId],
  );
  const garmentPreviewSrc = useMemo(() => {
    const query = new URLSearchParams({ slug: product.slug });
    if (selectedColorId) query.set("colorId", String(selectedColorId));
    return `/api/try-on/image?${query.toString()}`;
  }, [product.slug, selectedColorId]);

  const stockFor = useCallback(
    (sId: number) =>
      product.variants.find((v) => v.colorId === selectedColorId && v.sizeId === sId)?.stockQuantity ?? 0,
    [product.variants, selectedColorId],
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const ensurePoseHelper = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    try {
      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      let instance: PoseLandmarkerInstance;
      try {
        instance = (await vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "GPU" },
          runningMode: "VIDEO",
          numPoses: 1,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        })) as unknown as PoseLandmarkerInstance;
      } catch {
        instance = (await vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "CPU" },
          runningMode: "VIDEO",
          numPoses: 1,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        })) as unknown as PoseLandmarkerInstance;
      }
      landmarkerRef.current = instance;
      return instance;
    } catch {
      // Pose framing hint is optional; camera capture still works without it.
      return null;
    }
  }, []);

  // Start live camera when modal is open and no captured photo yet
  useEffect(() => {
    if (!open || personDataUrl) {
      stopCamera();
      return;
    }

    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus("error");
        setCameraError(
          "Trình duyệt không hỗ trợ bật camera hoặc trang chưa chạy qua HTTPS/localhost. Bạn có thể tải ảnh có sẵn lên để mặc thử.",
        );
        return;
      }

      setCameraStatus("starting");
      setCameraError("");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 960 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;
        setCameraStatus("ready");
        void ensurePoseHelper();
      } catch (err) {
        if (cancelled) return;
        setCameraStatus("error");
        const message =
          err instanceof DOMException && err.name === "NotAllowedError"
            ? "Bạn đã từ chối quyền truy cập camera. Hãy cấp quyền hoặc tải ảnh có sẵn lên để mặc thử."
            : "Không mở được camera. Hãy kiểm tra thiết bị hoặc tải ảnh có sẵn lên để mặc thử.";
        setCameraError(message);
      }
    }

    void start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, personDataUrl, facingMode, ensurePoseHelper, stopCamera]);

  // Lightweight pose check loop (~5fps) only to show framing guidance
  useEffect(() => {
    if (!open || personDataUrl || cameraStatus !== "ready") return;

    let active = true;
    const tick = () => {
      if (!active) return;
      const video = videoRef.current;
      const now = performance.now();
      if (video && video.readyState >= 2 && landmarkerRef.current && now - lastPoseTsRef.current > 200) {
        lastPoseTsRef.current = now;
        try {
          const result = landmarkerRef.current.detectForVideo(video, now);
          setFraming(evaluatePoseFraming(result.landmarks?.[0], product.productType));
        } catch {
          // Ignore transient video frame errors
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      active = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [open, personDataUrl, cameraStatus, product.productType]);

  const captureFromCamera = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const dataUrl = compressImageToJpegDataUrl(video, mirrored);
    if (!dataUrl) return;
    setPersonDataUrl(dataUrl);
    setResultDataUrl(null);
    setGenerateError("");
  }, [mirrored]);

  // Countdown timer for hands-free capture
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      captureFromCamera();
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown, captureFromCamera]);

  // Reset state when modal closes
  useEffect(() => {
    if (!open) {
      pollAbortRef.current?.abort();
      stopCamera();
      setCountdown(null);
      setPersonDataUrl(null);
      setResultDataUrl(null);
      setGenerateError("");
      setGenerating(false);
    }
  }, [open, stopCamera]);

  useEffect(() => {
    return () => {
      pollAbortRef.current?.abort();
      stopCamera();
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, [stopCamera]);

  function handleUploadPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const compressed = compressImageToJpegDataUrl(img, false);
      URL.revokeObjectURL(objectUrl);
      if (compressed) {
        setPersonDataUrl(compressed);
        setResultDataUrl(null);
        setGenerateError("");
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setGenerateError("Không đọc được tệp ảnh bạn đã chọn.");
    };
    img.src = objectUrl;
    event.target.value = "";
  }

  async function handleRunAiTryOn() {
    if (!personDataUrl || generating) return;
    pollAbortRef.current?.abort();
    const controller = new AbortController();
    pollAbortRef.current = controller;

    setGenerating(true);
    setGenerateError("");
    setGenerateStatusText("AI đang may và mặc trang phục lên dáng người của bạn (khoảng 15–40 giây)…");

    try {
      const startRes = await fetch("/api/try-on", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: product.slug,
          colorId: selectedColorId,
          personImageDataUrl: personDataUrl,
        }),
        signal: controller.signal,
      });

      const startJson = (await startRes.json().catch(() => null)) as {
        provider?: string;
        status?: string;
        imageUrl?: string;
        predictionId?: string;
        error?: string;
      } | null;

      if (startRes.status === 401) {
        const returnTo = `${window.location.pathname}${window.location.search}`;
        window.location.assign(`/dang-nhap?returnTo=${encodeURIComponent(returnTo)}`);
        return;
      }

      if (!startRes.ok || !startJson?.provider) {
        throw new Error(startJson?.error || "Không khởi tạo được tiến trình mặc thử AI.");
      }

      if (startJson.status === "completed" && startJson.imageUrl) {
        setResultDataUrl(startJson.imageUrl);
        setViewMode("result");
        return;
      }

      if (!startJson.predictionId) {
        throw new Error(startJson.error || "Không nhận được mã tiến trình từ máy chủ AI.");
      }

      const maxAttempts = 60;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (controller.signal.aborted) return;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        if (controller.signal.aborted) return;

        const pollQuery = new URLSearchParams({
          provider: startJson.provider,
          id: startJson.predictionId,
        });
        const pollRes = await fetch(`/api/try-on?${pollQuery.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const pollJson = (await pollRes.json().catch(() => null)) as {
          status?: string;
          imageUrl?: string;
          error?: string;
        } | null;

        if (pollRes.status === 401) {
          const returnTo = `${window.location.pathname}${window.location.search}`;
          window.location.assign(`/dang-nhap?returnTo=${encodeURIComponent(returnTo)}`);
          return;
        }

        if (!pollRes.ok) {
          throw new Error(pollJson?.error || "Lỗi khi nhận kết quả từ AI.");
        }

        if (pollJson?.status === "completed" && pollJson.imageUrl) {
          setResultDataUrl(pollJson.imageUrl);
          setViewMode("result");
          return;
        }

        if (pollJson?.status === "failed") {
          throw new Error(pollJson.error || "AI không thể xử lý ảnh này. Hãy thử chụp rõ hơn.");
        }
      }

      throw new Error("Quá thời gian chờ AI xử lý. Vui lòng thử lại.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setGenerateError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi mặc thử.");
    } finally {
      setGenerating(false);
      setGenerateStatusText("");
    }
  }

  function handleSwitchCamera() {
    setFacingMode((prev) => {
      const next = prev === "user" ? "environment" : "user";
      setMirrored(next === "user");
      return next;
    });
  }

  function handleRetake() {
    pollAbortRef.current?.abort();
    setGenerating(false);
    setResultDataUrl(null);
    setPersonDataUrl(null);
    setGenerateError("");
  }

  async function handleModalAddToCart() {
    setAddingToCart(true);
    try {
      await onAddToCart();
    } finally {
      setAddingToCart(false);
    }
  }

  function handleColorChange(colorId: number) {
    if (colorId === selectedColorId) return;
    pollAbortRef.current?.abort();
    setResultDataUrl(null);
    setGenerateError("");
    onColorChange(colorId);
  }

  // Close on Escape and lock body scroll while modal is open
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const currentStock = selectedVariant?.stockQuantity ?? 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Mặc thử ${product.name}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2.5 md:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Sparkles className="size-4 shrink-0 text-accent" aria-hidden="true" />
            <h2 className="truncate font-serif text-base md:text-lg">Mặc thử AI — {product.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng màn hình mặc thử"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium hover:bg-muted"
          >
            <X className="size-3.5" />
            <span>Thoát</span>
          </button>
        </header>

        <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1.4fr_1fr]">
          {/* Left stage: Camera / Photo Preview / AI Result */}
          <div className="relative flex min-h-[320px] flex-col items-center justify-center bg-neutral-950 p-3 md:min-h-[440px]">
            {resultDataUrl && personDataUrl ? (
              <div className="flex w-full flex-col items-center gap-3">
                <div className="flex rounded-full border border-white/15 bg-black/60 p-1 text-xs text-white">
                  <button
                    type="button"
                    onClick={() => setViewMode("result")}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 transition",
                      viewMode === "result" ? "bg-white font-medium text-black" : "text-white/80 hover:text-white",
                    )}
                  >
                    Ảnh mặc thử
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("compare")}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 transition",
                      viewMode === "compare" ? "bg-white font-medium text-black" : "text-white/80 hover:text-white",
                    )}
                  >
                    So sánh Trước / Sau
                  </button>
                </div>

                {viewMode === "result" ? (
                  <img
                    src={resultDataUrl}
                    alt={`Kết quả mặc thử ${product.name}`}
                    className="max-h-[52dvh] w-auto rounded-lg border border-white/15 object-contain"
                  />
                ) : (
                  <div className="relative flex max-h-[52dvh] select-none justify-center overflow-hidden rounded-lg border border-white/15">
                    <img
                      src={resultDataUrl}
                      alt="Sau khi mặc thử"
                      className="max-h-[52dvh] w-auto object-contain"
                    />
                    <img
                      src={personDataUrl}
                      alt="Ảnh gốc trước khi mặc thử"
                      className="absolute inset-0 h-full w-full object-contain"
                      style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                    />
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow"
                      style={{ left: `${compareSplit}%` }}
                    />
                    <span className="pointer-events-none absolute top-3 left-3 rounded bg-black/65 px-2 py-0.5 text-[11px] text-white">
                      Trước
                    </span>
                    <span className="pointer-events-none absolute top-3 right-3 rounded bg-black/65 px-2 py-0.5 text-[11px] text-white">
                      Sau
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={compareSplit}
                      onChange={(e) => setCompareSplit(Number(e.target.value))}
                      aria-label="Thanh kéo so sánh trước và sau"
                      className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <a
                    href={resultDataUrl}
                    download={`moc-studio-${product.slug}.png`}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black hover:bg-white/90"
                  >
                    <Download className="size-4" />
                    Tải ảnh về máy
                  </a>
                  <button
                    type="button"
                    onClick={handleRunAiTryOn}
                    disabled={generating}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-4 text-xs text-white hover:bg-black/80"
                  >
                    <Wand2 className="size-4" />
                    Mặc thử lại
                  </button>
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-4 text-xs text-white hover:bg-black/80"
                  >
                    <RefreshCw className="size-4" />
                    Chụp / chọn ảnh khác
                  </button>
                </div>
              </div>
            ) : personDataUrl ? (
              <div className="relative flex w-full flex-col items-center gap-3">
                <div className="relative flex justify-center">
                  <img
                    src={personDataUrl}
                    alt="Ảnh của bạn chuẩn bị mặc thử"
                    className="max-h-[52dvh] w-auto rounded-lg border border-white/15 object-contain"
                  />
                  {generating && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-lg bg-black/75 p-6 text-center text-white">
                      <Loader2 className="size-9 animate-spin text-accent" />
                      <p className="max-w-sm text-sm font-medium">{generateStatusText}</p>
                      <p className="text-xs text-white/70">Đừng đóng cửa sổ này trong khi AI đang tạo ảnh.</p>
                    </div>
                  )}
                </div>

                {generateError && (
                  <div className="max-w-lg rounded-lg bg-destructive/90 px-4 py-2.5 text-center text-xs text-white">
                    {generateError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunAiTryOn}
                    disabled={generating}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-black shadow hover:bg-white/90 disabled:opacity-50"
                  >
                    <Wand2 className="size-4" />
                    {generating ? "Đang xử lý…" : "Mặc thử lên ảnh này"}
                  </button>
                  <button
                    type="button"
                    onClick={handleRetake}
                    disabled={generating}
                    className="inline-flex h-11 items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-4 text-xs text-white hover:bg-black/80 disabled:opacity-50"
                  >
                    <RefreshCw className="size-4" />
                    Chụp lại
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative flex w-full flex-col items-center gap-3">
                <div className="relative flex w-full justify-center overflow-hidden rounded-lg">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={cn(
                      "max-h-[52dvh] w-auto rounded-lg object-contain",
                      mirrored && "-scale-x-100",
                    )}
                  />

                  {cameraStatus === "ready" && (
                    <div
                      className={cn(
                        "pointer-events-none absolute inset-4 rounded-lg border-2 border-dashed transition-colors",
                        framing.ready ? "border-emerald-400/80" : "border-white/30",
                      )}
                    />
                  )}

                  {countdown !== null && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
                      <span className="font-serif text-7xl font-bold text-white drop-shadow-lg">
                        {countdown}
                      </span>
                    </div>
                  )}

                  {cameraStatus === "ready" && (
                    <div
                      className={cn(
                        "pointer-events-none absolute bottom-3 left-4 right-4 mx-auto max-w-md rounded-full px-4 py-1.5 text-center text-xs font-medium text-white backdrop-blur-xs",
                        framing.ready ? "bg-emerald-600/85" : "bg-black/70",
                      )}
                    >
                      {framing.hint}
                    </div>
                  )}

                  {cameraStatus === "starting" && (
                    <div className="absolute inset-0 flex min-h-[320px] flex-col items-center justify-center gap-2 bg-black/75 text-white">
                      <Loader2 className="size-7 animate-spin" />
                      <p className="text-sm">Đang khởi động camera…</p>
                    </div>
                  )}

                  {cameraStatus === "error" && (
                    <div className="flex min-h-[340px] w-full flex-col items-center justify-center gap-4 rounded-lg border border-white/15 bg-black/85 p-6 text-center text-white">
                      <Camera className="size-9 text-white/75" />
                      <p className="max-w-md text-sm leading-relaxed text-white/90">{cameraError}</p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black hover:bg-white/90"
                      >
                        <Upload className="size-4" />
                        Tải ảnh từ thiết bị
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={captureFromCamera}
                    disabled={cameraStatus !== "ready" || countdown !== null}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black shadow hover:bg-white/90 disabled:opacity-50"
                  >
                    <Camera className="size-4" />
                    Chụp ngay
                  </button>
                  <button
                    type="button"
                    onClick={() => setCountdown(3)}
                    disabled={cameraStatus !== "ready" || countdown !== null}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-4 text-xs text-white hover:bg-black/80 disabled:opacity-50"
                    title="Đếm ngược 3 giây để bạn lùi lại đứng trước camera"
                  >
                    <Timer className="size-4" />
                    Hẹn giờ 3s
                  </button>
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    disabled={cameraStatus !== "ready"}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-3.5 text-xs text-white hover:bg-black/80 disabled:opacity-50"
                  >
                    <SwitchCamera className="size-4" />
                    Đổi cam
                  </button>
                  <button
                    type="button"
                    onClick={() => setMirrored((m) => !m)}
                    aria-pressed={mirrored}
                    className={cn(
                      "inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs transition",
                      mirrored
                        ? "border-white bg-white/20 text-white"
                        : "border-white/25 bg-black/60 text-white/80 hover:bg-black/80",
                    )}
                  >
                    <FlipHorizontal className="size-4" />
                    Lật gương
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-3.5 text-xs text-white hover:bg-black/80"
                  >
                    <Upload className="size-4" />
                    Tải ảnh lên
                  </button>
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadPhoto}
              className="hidden"
            />
          </div>

          {/* Right sidebar: Product details, Color, Size, Add to cart */}
          <aside className="flex flex-col gap-5 border-t border-border p-4 md:p-5 lg:border-t-0 lg:border-l">
            <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-3">
              <div className="size-20 shrink-0 overflow-hidden rounded border border-border bg-muted">
                <img
                  src={garmentPreviewSrc}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-block rounded bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  {categoryInfo.label}
                </span>
                <p className="mt-1 truncate text-sm font-medium">{product.name}</p>
                <p className="text-sm text-accent">{formatPrice(effectivePrice(product))}</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Màu sắc: <span className="text-foreground">{selectedColor?.name ?? "Mặc định"}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2.5">
                {product.colorOptions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`Chọn màu ${c.name}`}
                    aria-pressed={c.id === selectedColorId}
                    onClick={() => handleColorChange(c.id)}
                    className={cn(
                      "size-8 rounded-full border border-foreground/20 ring-offset-2 ring-offset-background transition",
                      c.id === selectedColorId && "ring-2 ring-foreground",
                    )}
                    style={{ backgroundColor: c.hexCode }}
                  />
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Kích cỡ</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.sizeOptions.map((s) => {
                  const out = stockFor(s.id) === 0;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={out}
                      aria-pressed={s.id === selectedSizeId}
                      onClick={() => onSizeChange(s.id)}
                      className={cn(
                        "h-9 min-w-11 border px-3 text-xs transition-colors",
                        s.id === selectedSizeId
                          ? "border-foreground bg-foreground text-background"
                          : "border-border hover:border-foreground",
                        out && "cursor-not-allowed text-muted-foreground line-through opacity-50",
                      )}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/25 p-3.5 text-xs leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">Mẹo để mặc thử đẹp nhất</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>Đứng nơi đủ sáng, không ngược sáng, nền phía sau gọn gàng.</li>
                <li>Giữ toàn bộ phần thân trên (hoặc tới đầu gối với váy/quần) nằm trong khung hình.</li>
                <li>Dùng nút <strong>Hẹn giờ 3s</strong> để lùi xa camera thoải mái trước khi chụp.</li>
              </ul>
            </div>

            <div className="mt-auto space-y-2">
              {cartError && <p className="text-xs text-destructive">{cartError}</p>}
              <button
                type="button"
                onClick={handleModalAddToCart}
                disabled={addingToCart || (!!selectedVariant && currentStock === 0)}
                className="flex h-11 w-full items-center justify-center gap-2 bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:opacity-50"
              >
                {addedToCart ? (
                  <>
                    <Check className="size-4" /> Đã thêm vào giỏ hàng
                  </>
                ) : addingToCart ? (
                  "Đang thêm..."
                ) : (
                  "Thêm vào giỏ hàng"
                )}
              </button>
              {addedToCart && (
                <Link
                  href="/gio-hang"
                  className="block text-center text-xs underline underline-offset-4"
                >
                  Xem giỏ hàng
                </Link>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>,
    document.body,
  );
}
