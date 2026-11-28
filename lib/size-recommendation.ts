import type { ProductSizeGuide } from "./size-types"

export type BodyMeasurements = {
  height?: number | null
  weight?: number | null
  bust?: number | null
  waist?: number | null
  hip?: number | null
}

type MeasurementDimension = {
  input: keyof BodyMeasurements
  min: keyof ProductSizeGuide
  max: keyof ProductSizeGuide
  floor?: number
}

const dimensions: MeasurementDimension[] = [
  { input: "height", min: "heightMin", max: "heightMax", floor: 40 },
  { input: "weight", min: "weightMin", max: "weightMax", floor: 1 },
  { input: "bust", min: "bustMin", max: "bustMax" },
  { input: "waist", min: "waistMin", max: "waistMax" },
  { input: "hip", min: "hipMin", max: "hipMax" },
]

export function parseSizeGuide(value: unknown): ProductSizeGuide[] {
  if (!value) return []

  let parsed: unknown
  try {
    parsed = typeof value === "string" ? JSON.parse(value) : value
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []

  const seenSizeIds = new Set<number>()
  return parsed.flatMap((entry): ProductSizeGuide[] => {
    if (!entry || typeof entry !== "object") return []
    const row = entry as Record<string, unknown>
    const sizeId = Number(row.sizeId)
    if (!Number.isSafeInteger(sizeId) || sizeId <= 0 || seenSizeIds.has(sizeId)) return []
    seenSizeIds.add(sizeId)

    const height = readRange(row, "heightMin", "heightMax", 40)
    const weight = readRange(row, "weightMin", "weightMax", 1)
    const bust = readRange(row, "bustMin", "bustMax")
    const waist = readRange(row, "waistMin", "waistMax")
    const hip = readRange(row, "hipMin", "hipMax")
    if (!height || !weight || !bust || !waist || !hip || [height, weight, bust, waist, hip].every(([min, max]) => min === null && max === null)) return []

    return [{
      sizeId,
      heightMin: height[0],
      heightMax: height[1],
      weightMin: weight[0],
      weightMax: weight[1],
      bustMin: bust[0],
      bustMax: bust[1],
      waistMin: waist[0],
      waistMax: waist[1],
      hipMin: hip[0],
      hipMax: hip[1],
    }]
  })
}

function readRange(
  row: Record<string, unknown>,
  minKey: string,
  maxKey: string,
  floor = 20,
): [number | null, number | null] | null {
  const minRaw = row[minKey]
  const maxRaw = row[maxKey]
  const minEmpty = minRaw === null || minRaw === undefined || minRaw === ""
  const maxEmpty = maxRaw === null || maxRaw === undefined || maxRaw === ""
  if (minEmpty && maxEmpty) return [null, null]
  const min = minEmpty ? null : Number(minRaw)
  const max = maxEmpty ? null : Number(maxRaw)
  if ((min !== null && (!Number.isFinite(min) || min < floor || min > 250)) ||
      (max !== null && (!Number.isFinite(max) || max < floor || max > 250)) ||
      (min !== null && max !== null && min > max)) return null
  return [min, max]
}

export function recommendProductSize(
  guide: ProductSizeGuide[],
  measurements: BodyMeasurements,
):
  | { status: "match" | "near-match"; sizeIds: number[] }
  | { status: "insufficient-data" | "no-measurements" | "invalid-measurements" } {
  const entered = dimensions.filter(({ input }) => measurements[input] != null)
  if (entered.length === 0) return { status: "no-measurements" }
  if (entered.some(({ input, floor = 20 }) => {
    const value = measurements[input]
    return value == null || !Number.isFinite(value) || value < floor || value > 250
  })) return { status: "invalid-measurements" }

  const eligible = guide.filter((row) =>
    entered.every(({ min, max }) => row[min] != null || row[max] != null),
  )
  if (eligible.length === 0) return { status: "insufficient-data" }

  const matching = eligible
    .filter((row) =>
      entered.every(({ input, min, max }) => {
        const value = measurements[input]
        return value != null && (row[min] == null || value >= row[min]!) && (row[max] == null || value <= row[max]!)
      }),
    )
    .sort((left, right) => distance(left, entered, measurements) - distance(right, entered, measurements))

  if (matching.length > 0) return { status: "match", sizeIds: matching.map((row) => row.sizeId) }

  const nearest = [...eligible]
    .sort((left, right) =>
      distance(left, entered, measurements) - distance(right, entered, measurements) ||
      left.sizeId - right.sizeId,
    )
    .slice(0, 2)
  return { status: "near-match", sizeIds: nearest.map((row) => row.sizeId) }
}

function distance(
  row: ProductSizeGuide,
  entered: typeof dimensions[number][],
  measurements: BodyMeasurements,
): number {
  return entered.reduce((sum, { input, min, max }) => {
    const value = measurements[input]!
    const low = row[min]
    const high = row[max]
    const gap = low != null && value < low ? low - value : high != null && value > high ? value - high : 0
    const span = low != null && high != null ? high - low : Math.max((high ?? low ?? value) * 0.1, 1)
    return sum + gap / Math.max(span, 1)
  }, 0)
}
