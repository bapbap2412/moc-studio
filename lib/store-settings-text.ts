export function readTextSetting(value: unknown, fallback: string): string {
  const text = String(value ?? "");
  const replacementMarkers = text.match(/[A-Za-zÀ-ỹ]\?{1,2}[A-Za-zÀ-ỹ]/gu) ?? [];
  return text.includes("\uFFFD") || replacementMarkers.length >= 2 ? fallback : text;
}
