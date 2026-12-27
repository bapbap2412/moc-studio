/** Normalize Vietnamese text so accented and unaccented spellings are treated alike. */
function normalizeReviewText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLocaleLowerCase("vi-VN");
}

export function getBannedReviewTerms(value: string): string[] {
  return [...new Set(value.split(/[\n,;]+/).map((term) => term.trim()).filter(Boolean))];
}

export function containsBannedReviewTerm(comment: string, terms: string[]): boolean {
  const normalizedComment = normalizeReviewText(comment);
  return terms.some((term) => {
    const normalizedTerm = normalizeReviewText(term);
    if (!normalizedTerm) return false;
    const escaped = normalizedTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, "u").test(normalizedComment);
  });
}
