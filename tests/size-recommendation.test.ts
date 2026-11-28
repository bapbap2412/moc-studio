import assert from "node:assert/strict"
import test from "node:test"
import { parseSizeGuide, recommendProductSize } from "../lib/size-recommendation"

const guide = [
  { sizeId: 2, bustMin: 80, bustMax: 84, waistMin: 64, waistMax: 68, hipMin: 88, hipMax: 92 },
  { sizeId: 3, bustMin: 84, bustMax: 90, waistMin: 68, waistMax: 74, hipMin: 92, hipMax: 98 },
]

test("recommends product sizes whose ranges contain every entered measurement", () => {
  assert.deepEqual(
    recommendProductSize(guide, { bust: 86, waist: 70, hip: null }),
    { status: "match", sizeIds: [3] },
  )
})

test("suggests the nearest product sizes when measurements fall outside all ranges", () => {
  assert.deepEqual(
    recommendProductSize(guide, { bust: 92, waist: 75, hip: null }),
    { status: "near-match", sizeIds: [3, 2] },
  )
})

test("asks for another measurement when the chart cannot compare all entered values", () => {
  assert.deepEqual(
    recommendProductSize(
      [{ sizeId: 2, bustMin: 80, bustMax: 84, waistMin: null, waistMax: null, hipMin: null, hipMax: null }],
      { bust: 82, waist: 65, hip: null },
    ),
    { status: "insufficient-data" },
  )
})

test("requires at least one body measurement", () => {
  assert.deepEqual(
    recommendProductSize(guide, { bust: null, waist: null, hip: null }),
    { status: "no-measurements" },
  )
})

test("rejects body measurements outside the supported range", () => {
  assert.deepEqual(
    recommendProductSize(guide, { bust: 260, waist: null, hip: null }),
    { status: "invalid-measurements" },
  )
})

test("matches open-ended and height/weight guide ranges", () => {
  assert.deepEqual(
    recommendProductSize([
      { sizeId: 2, heightMin: 150, heightMax: 165, weightMin: 40, weightMax: 55, bustMin: null, bustMax: 96, waistMin: null, waistMax: null, hipMin: null, hipMax: null },
      { sizeId: 3, heightMin: 160, heightMax: 175, weightMin: 55, weightMax: 70, bustMin: null, bustMax: 100, waistMin: null, waistMax: null, hipMin: null, hipMax: null },
    ], { height: 162, weight: 54, bust: 92 }),
    { status: "match", sizeIds: [2] },
  )
})

test("parses valid stored charts and keeps one-sided measurement ranges", () => {
  assert.deepEqual(
    parseSizeGuide(JSON.stringify([
      guide[0],
      { sizeId: 0, bustMin: 20, bustMax: 30 },
      { sizeId: 4, bustMin: 20, bustMax: null },
    ])),
    [
      { ...guide[0], heightMin: null, heightMax: null, weightMin: null, weightMax: null },
      { sizeId: 4, heightMin: null, heightMax: null, weightMin: null, weightMax: null, bustMin: 20, bustMax: null, waistMin: null, waistMax: null, hipMin: null, hipMax: null },
    ],
  )
})
