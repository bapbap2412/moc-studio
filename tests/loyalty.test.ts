import assert from "node:assert/strict";
import test from "node:test";
import { calculateLoyaltyPoints, getMembershipTier, isValidDateOfBirth } from "../lib/loyalty";

test("membership tiers use the published point thresholds", () => {
  assert.equal(getMembershipTier(0).name, "Member");
  assert.equal(getMembershipTier(2999).name, "Member");
  assert.equal(getMembershipTier(3000).name, "Silver");
  assert.equal(getMembershipTier(4999).name, "Silver");
  assert.equal(getMembershipTier(5000).name, "Gold");
  assert.equal(getMembershipTier(9999).name, "Gold");
  assert.equal(getMembershipTier(10000).name, "Diamond");
});

test("Member Day doubles points for qualifying order value", () => {
  assert.equal(calculateLoyaltyPoints(12_500, false), 12);
  assert.equal(calculateLoyaltyPoints(12_500, true), 25);
  assert.equal(calculateLoyaltyPoints(500, true), 1);
});

test("birthday accepts valid past dates and rejects invalid or future dates", () => {
  const today = new Date("2026-11-25T12:00:00.000Z");
  assert.equal(isValidDateOfBirth("1990-02-28", today), true);
  assert.equal(isValidDateOfBirth("2026-02-30", today), false);
  assert.equal(isValidDateOfBirth("2027-01-01", today), false);
  assert.equal(isValidDateOfBirth("", today), false);
});
