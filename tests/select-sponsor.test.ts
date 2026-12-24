import assert from "node:assert/strict";
import { test } from "node:test";
import { selectSponsor } from "../src/lib/select-sponsor";

const context = {
  zipCode: "01234",
  placement: "property-detail",
  now: new Date("2026-11-18T12:00:00Z"),
};

const sponsor = {
  id: "a",
  approved: true,
  active_status: true,
  placements: ["property-detail"],
  starts_at: "2026-11-18T12:00:00Z",
  ends_at: "2026-11-19T12:00:00Z",
  priority: 1,
  service_zip_codes: ["01234"],
};

test("matches an exact ZIP with a leading zero at the campaign start", () => {
  assert.equal(selectSponsor(context, [sponsor])?.id, "a");
});

test("matches a nearby sponsor at 10 miles and rejects one beyond it", () => {
  const nearby = { ...sponsor, service_zip_codes: ["01235"] };
  assert.equal(selectSponsor(context, [{ ...nearby, distanceMiles: 10 }])?.id, "a");
  assert.equal(selectSponsor(context, [{ ...nearby, distanceMiles: 10.01 }]), undefined);
});

test("rejects inactive, unapproved, expired, and wrong-placement sponsors", () => {
  const ineligible = [
    { ...sponsor, active_status: false },
    { ...sponsor, approved: false },
    { ...sponsor, starts_at: "2026-11-17T12:00:00Z", ends_at: context.now.toISOString() },
    { ...sponsor, placements: ["home"] },
  ];
  for (const candidate of ineligible) {
    assert.equal(selectSponsor(context, [candidate]), undefined);
  }
});

test("ranks by priority, then breaks ties by ID regardless of input order", () => {
  const tied = { ...sponsor, id: "b" };
  const higher = { ...tied, priority: 2 };
  assert.equal(selectSponsor(context, [sponsor, higher])?.id, "b");
  assert.equal(selectSponsor(context, [sponsor, tied])?.id, "a");
  assert.equal(selectSponsor(context, [tied, sponsor])?.id, "a");
});

test("returns no sponsor for a different ZIP or an empty candidate list", () => {
  assert.equal(selectSponsor({ ...context, zipCode: "99999" }, [sponsor]), undefined);
  assert.equal(selectSponsor(context, []), undefined);
});

test("rejects missing and invalid nearby distances", () => {
  const nearby = { ...sponsor, service_zip_codes: ["01235"] };

  for (const distanceMiles of [undefined, null, -1, NaN, Infinity]) {
    assert.equal(selectSponsor(context, [{ ...nearby, distanceMiles }]), undefined);
  }
});

test("rejects future campaigns and missing or malformed dates", () => {
  const ineligible = [
    { ...sponsor, starts_at: "2026-11-18T12:00:01Z" },
    { ...sponsor, starts_at: null },
    { ...sponsor, ends_at: null },
    { ...sponsor, starts_at: "not-a-date" },
  ];

  for (const candidate of ineligible) {
    assert.equal(selectSponsor(context, [candidate]), undefined);
  }
});

test("breaks an exact-versus-nearby priority tie by sponsor ID", () => {
  const exact = { ...sponsor, id: "b-exact" };
  const nearby = {
    ...sponsor,
    id: "a-nearby",
    service_zip_codes: ["01235"],
    distanceMiles: 4.5,
  };

  assert.equal(selectSponsor(context, [exact, nearby])?.id, nearby.id);
  assert.equal(selectSponsor(context, [nearby, exact])?.id, nearby.id);
});
