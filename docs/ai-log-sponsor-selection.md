## Prompts

### ChatGPT

I shared the assignment screenshots and asked ChatGPT to walk me through

every requirement. After the first five selector tests passed, I shared the

results and asked for help with the edge-case review.

### Gemini

I gave Gemini the original TypeScript sponsor selector and asked it to find

bugs and suggest tests for campaign dates, ZIP codes, distances, approvals,

empty candidate lists, and ties. I asked it to use fictional data and base

the checks on the property's location.

I also asked for tests for the planned click route. The route takes a

sponsor ID, checks that the sponsor is approved, and redirects to the HTTPS

address saved on that sponsor's record.

I gave Gemini these rules:

- A sponsor must be approved, active, and allowed in the placement.

- A campaign qualifies at its start time and stops qualifying at its end time.

- The property's ZIP code must match a service ZIP, or the property must be

  within 10 miles.

- The highest priority wins. If priorities tie, the sponsor ID that comes

  first in text order wins.

The code I sent Gemini used `distanceMiles?: number` and checked

`distance !== undefined`. Commit `e39b87f` has the corrected code.

## Lab 6 follow-up

### ChatGPT

Adversarial prompt from the assignment:

> Act as an adversarial tester for this contextual sponsor-selection function.
> Generate boundary cases involving dates, ZIP codes, empty data, ties,
> unapproved records, and unsafe URLs. Do not propose user profiling.

The review checked the inclusive start and exclusive end, tie ordering under
reversed input, unknown ZIP points, and caller-supplied redirect destinations.
It also suggested testing malformed HTTPS addresses and URLs with credentials.

Accepted: retain the stored destination behind a sponsor-ID lookup, reject
missing geographic points for nearby matching, and cover both in tests.
Rejected: using a zero-mile default for missing coordinates, which would qualify
a sponsor without geographic evidence.

Verification: all 13 selector, distance, and destination tests passed in Node
24 against the Lab 6 patch. The live redirect and database checks are in
`docs/lab6-sponsor-matching.md`.

Commit: add the Lab 6 commit SHA after applying and committing the patch.

### Gemini

The original prompt summary above is from the working copy. Add the actual
useful and rejected recommendations from the Gemini response, which test or
manual check verified each accepted change, and its commit SHA. If that
response is unavailable, run the checkpoint prompt above in Gemini with the
selector and redirect validator, then record the actual result.
