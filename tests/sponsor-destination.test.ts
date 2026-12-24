import assert from "node:assert/strict";
import { test } from "node:test";
import { approvedSponsorDestination } from "../src/lib/sponsor-destination";

test("uses the HTTPS address on an approved sponsor record", () => {
  const sponsor = { approved: true, website: "https://example.com/partner" };
  assert.equal(approvedSponsorDestination(sponsor)?.href, sponsor.website);
});

test("rejects missing and unapproved sponsor records", () => {
  assert.equal(approvedSponsorDestination(null), undefined);
  assert.equal(
    approvedSponsorDestination({ approved: false, website: "https://example.com" }),
    undefined,
  );
});

test("rejects malformed addresses, relative links, non-HTTPS URLs and user info", () => {
  for (const website of [
    null,
    "",
    "/partner",
    "//example.com/partner",
    "http://example.com",
    "javascript:void(0)",
    "https://",
    "https:///example.com",
    "https://example.com\\partner",
    "https://example.com\n",
    "https://user:password@example.com",
  ]) {
    assert.equal(approvedSponsorDestination({ approved: true, website }), undefined);
  }
});
