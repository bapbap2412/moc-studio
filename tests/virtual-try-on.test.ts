import assert from "node:assert/strict";
import { getFreeTryOnModelOrder } from "../lib/free-try-on";
import {
  evaluatePoseFraming,
  getTryOnCategory,
  isVirtualTryOnSupported,
  type PoseLandmark,
} from "../lib/virtual-try-on";

function makeLandmarks(overrides: Record<number, PoseLandmark>): PoseLandmark[] {
  const list: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0,
  }));
  for (const [index, value] of Object.entries(overrides)) {
    list[Number(index)] = value;
  }
  return list;
}

assert.equal(isVirtualTryOnSupported("shirt"), true);
assert.equal(isVirtualTryOnSupported("jacket"), true);
assert.equal(isVirtualTryOnSupported("dress"), true);
assert.equal(isVirtualTryOnSupported("skirt"), true);
assert.equal(isVirtualTryOnSupported("pants"), true);
assert.equal(isVirtualTryOnSupported("shoes"), false);
assert.equal(isVirtualTryOnSupported("wallet"), false);

assert.equal(getTryOnCategory("shirt").fashn, "tops");
assert.equal(getTryOnCategory("shirt").replicate, "upper_body");
assert.equal(getTryOnCategory("pants").fashn, "bottoms");
assert.equal(getTryOnCategory("pants").replicate, "lower_body");
assert.equal(getTryOnCategory("dress").fashn, "one-pieces");
assert.equal(getTryOnCategory("dress").replicate, "dresses");
assert.deepEqual(getFreeTryOnModelOrder("skirt"), ["idm-vton"]);
assert.deepEqual(getFreeTryOnModelOrder("pants"), ["oot-diffusion"]);

const noPose = evaluatePoseFraming(undefined, "shirt");
assert.equal(noPose.ready, false);

const upperReady = evaluatePoseFraming(
  makeLandmarks({
    11: { x: 0.6, y: 0.3, visibility: 0.9 },
    12: { x: 0.4, y: 0.3, visibility: 0.9 },
    23: { x: 0.58, y: 0.65, visibility: 0.85 },
    24: { x: 0.42, y: 0.65, visibility: 0.85 },
  }),
  "shirt",
);
assert.equal(upperReady.ready, true);

const dressMissingKnees = evaluatePoseFraming(
  makeLandmarks({
    11: { x: 0.6, y: 0.3, visibility: 0.9 },
    12: { x: 0.4, y: 0.3, visibility: 0.9 },
    23: { x: 0.58, y: 0.65, visibility: 0.85 },
    24: { x: 0.42, y: 0.65, visibility: 0.85 },
  }),
  "dress",
);
assert.equal(dressMissingKnees.ready, false);

const dressReady = evaluatePoseFraming(
  makeLandmarks({
    11: { x: 0.6, y: 0.25, visibility: 0.9 },
    12: { x: 0.4, y: 0.25, visibility: 0.9 },
    23: { x: 0.58, y: 0.55, visibility: 0.85 },
    24: { x: 0.42, y: 0.55, visibility: 0.85 },
    25: { x: 0.58, y: 0.8, visibility: 0.8 },
    26: { x: 0.42, y: 0.8, visibility: 0.8 },
  }),
  "dress",
);
assert.equal(dressReady.ready, true);

console.log("All virtual-try-on tests passed.");
