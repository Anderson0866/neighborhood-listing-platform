import assert from "node:assert/strict";
import { test } from "node:test";
import {
  eligibleServiceZipCodes,
  nearestServiceDistanceMiles,
} from "../src/lib/sponsor-distance";

test("includes the exact and nearby ZIPs and excludes a distant ZIP", () => {
  assert.deepEqual(eligibleServiceZipCodes("90001"), ["90001", "90002"]);
  assert.deepEqual(eligibleServiceZipCodes("94103"), ["94103"]);
});

test("keeps an exact ZIP outside the class dataset and rejects invalid ZIPs", () => {
  assert.deepEqual(eligibleServiceZipCodes("01234"), ["01234"]);
  assert.deepEqual(eligibleServiceZipCodes("1234"), []);
  assert.deepEqual(eligibleServiceZipCodes("constructor"), []);
});

test("ignores service ZIPs that have no geographic point", () => {
  assert.equal(nearestServiceDistanceMiles("90001", ["99999"]), undefined);
  assert.equal(
    nearestServiceDistanceMiles("90001", ["constructor", "90002"]),
    nearestServiceDistanceMiles("90001", ["90002"]),
  );
});
