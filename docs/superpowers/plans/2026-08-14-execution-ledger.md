# SDD ledger — plan: docs/superpowers/plans/2026-08-14-one-account-two-sides.md

Spec: docs/superpowers/specs/2026-08-14-two-sided-saas-design.md (read, binding authority)
Branch: feat/one-account-saas (main merged at 4ee3231 — known-good fallback demo)

## Pre-flight conflict scan

### Shared file / interface pairs

| Pair | Produces → Consumes | Finding |
|---|---|---|
| T1 → T2 | `User` model → `userService` | clean |
| T1 → T3 | `User.credits`, `TryOnJob.userId` → credit gate | clean |
| T1 → T4 | `TryOnJob.userId` → history query | clean |
| T2 → T3 | `optionalUser` → try-on route | clean |
| T2 → T4 | `requireUser` → history route | clean |
| T2 → T5 | `/users/*` endpoints → account hooks | clean |
| T3 → T4 | both edit try-on.service/controller/routes | sequential, no overlap in edited regions |
| T4 → T9 | `HistoryEntry` → `useHistory` | clean, type mirrored explicitly |
| T5 → T6,T8,T9,T10 | `useUser`/`getUserId`/query keys | clean |
| T5 → T8 | both edit `lib/api.ts` | sequential; T5 adds header, T8 adds status |
| **T6 → T9** | sign-in redirects to `/dashboard` | **DEFECT — see ruling 1** |
| T6 → T8,T9 | AppNav renders `{n} credits` | clean, one string asserted in 3 specs |
| T7 → T8 | both edit `TryOnPageView` | sequential; T7 adds `crop={false}`, T8 adds paywall |
| T10 → T11 | `user.storePlatform` → merchant header | clean |

### Self-consistency, per task

T1 clean · T2 clean · T3 clean (credit check sits inside the existing try/catch, so
uploads are still unlinked on a 402) · T4 clean (`/history` declared before `/:id`,
matching the product router's documented trap) · **T5 defect — ruling 2** ·
T6 see ruling 1 · T7 clean (`getByTestId('generate')` and the `Choose your photo`
label both exist on main) · T8 clean (the missing HTTP status is already called
out as a step, not a hidden gap) · T9 clean · T10 clean · T11 clean ·
T12 clean · T13 clean

### Rulings

**Ruling 1 — T6/T9 ordering.** T6's sign-in test asserts it lands on `/dashboard`
and sees `3 credits`, but `/dashboard` is not built until T9. Reordering does not
help: T9's own test expects a redirect to `/signin`. Decision: **T6 redirects to
`/try-on`** (which exists, and carries AppNav's credit chip); **T9 changes that one
line to `/dashboard`** and updates T6's assertion accordingly. Both tasks stay
independently green. Cost if wrong: one line changed twice, caught immediately by
T6's own test.

**Ruling 2 — apiFetch header merge.** `apiFetch` spreads `...options` *after* its
headers object, so any caller passing `headers` silently drops `Content-Type`.
T5 adds `x-tryfit-user` to that same object. Decision: **T5 must build one merged
headers object explicitly** — `{...(isFormData ? {} : {'Content-Type': ...}), ...(userId ? {'x-tryfit-user': userId} : {}), ...options?.headers}` — and pass it after the
`...options` spread, not before. Cost if wrong: multipart try-on posts lose their
boundary or JSON posts lose their content type; caught by the existing try-on specs.

---

## Progress

### Standing instructions (user, 2026-08-14)
- Branch: feat/one-account-saas, stacked on the open PR branch feat/two-engine-try-on. Do NOT merge to main.
- Commit progressively, one commit per task minimum.
- NO Co-Authored-By / co-author trailer in any commit message.
- Every task verified with the project's Playwright suites + type-check + lint.
- After Task 13: write a full manual end-to-end test guide.

Task 1: implementer flagged productId/presetModelId as missing ON DELETE SET NULL.
  Checked pg_constraint directly: confdeltype='n' (SET NULL) on all three FKs —
  Prisma defaults optional relations to SetNull. Concern closed, no action. CLAUDE.md accurate.
Task 1: stale IDE diagnostic on prisma.user in seed.ts — `npm run type-check` exits 0 and
  the generated client contains User. Language server lag, not a defect.
Task 1: minor (deferred): userId/user placed at end of TryOnJob blocks, not beside productId. Cosmetic.
Task 1: minor (deferred): seed passes credits:3 explicitly though it is the schema default. Matches brief verbatim.
Task 1: cannot-verify items resolved by controller — seed prints "products: 11 presets: 7 events: 240 user: demo@tryfit.ai"; Task 2 brief owns user.spec.ts.
Task 1: complete (commits 4b2f822..7512da3, review clean)
Task 2: Ruling: CORS allowedHeaders lacks 'x-tryfit-user' (app.ts:20). Confirmed real — harmless
  today because the Next rewrite makes browser requests same-origin (no preflight), but any direct
  API call from a browser would fail preflight. Fix in Task 2 since the header is this module's
  contract. Cost if wrong: one extra allowed header, no downside.
Task 2: review clean (spec ✅, quality approved). Minors deferred:
  - req.userId as string assertions in user.controller.ts:74,80 (safe; requireUser guarantees it)
  - connectStore does findUnique+update (2 round trips) to keep apiKey stable — required by the spec
Task 2: brief defect found by implementer — sample used a default import for prisma, but lib/prisma
  exports it named. Compiles, undefined at runtime. Caught by the failing-test run, fixed. Plan bug, not impl bug.
Task 2: fix round 1/5 dispatched — CORS allowedHeaders + preflight regression test.
Task 2: fix round 1/5 (1 addressed, 0 open; commits 99abff5..7e26ef0). Controller self-verified this
  2-line diff instead of dispatching a scoped re-review — proportionate to the change, recorded as a
  deliberate process deviation.
Task 2: complete (commits 7512da3..7e26ef0, review clean, 58 backend tests)
Task 3: Ruling: 402 body carries no meta.credits. My plan's Interfaces line claimed it, but no step
  populated it and ApiError/errorHandler have no meta path for generic errors. Frontend does not need
  it — Task 8 detects status 402 and re-reads the balance from GET /users/me, which is the single
  source of truth. Implementer was right to omit it. Cost if wrong: Task 8 needs one extra fetch it
  was already making.
Task 3: plan defect (mine) — brief's 402 message lacked the word "credit" while its own verbatim test
  asserted /credit/i. Implementer reconciled to 'You have no credits left. Upgrade to continue.'
Task 3: review found 2 CRITICAL, both traceable to my brief's Step 4 snippet:
  - credit charged BEFORE validation; a rejected request cost a credit and produced no job row
  - findUnique-then-update decrement is a TOCTOU race; concurrent requests could drive credits negative
Task 3: fix round 1/5 dispatched — charge moved inside a $transaction with the job create, using
  updateMany({credits:{gt:0}}) as the atomic conditional write. Two regression tests added.
Task 3: fix round 1/5 (2 addressed, 0 open; commits 0ac68ff..46af2ca). Re-review confirmed the old
  pre-validation block deleted (not bypassed), charge+create atomic in one tx, 401/402 split intact,
  anonymous path untouched, refund unchanged with no double-refund path.
Task 3: minor (deferred): refund write uses .catch(() => undefined) — a silently failed refund costs
  the user a credit. Pre-existing codebase pattern, not introduced here. Flag to final review.
Task 3: complete (commits 7e26ef0..46af2ca, review clean, 64 backend tests)
Task 4: review found 2 Important:
  - HistoryEntry.status typed as bare string while sibling TryOnJobResponse.status uses TryOnStatus;
    frontend mirrors this contract by hand, so the literals matter.
  - the "never leaks another account" test could not fail — its only protection was a job left by an
    earlier test in the same file under workers:1. Passes even with scoping deleted.
Task 4: minor (deferred): HistoryEntry declared in try-on.service.ts rather than try-on.types.ts.
Task 4: minor (deferred): take:24 hardcoded, no cursor — a future full-history view silently truncates.
Task 4: fix round 1/5 dispatched — enum on status, leak test rewritten to own both accounts, with
  red-then-green evidence required (temporarily drop the scoping, prove the test fails).
Task 4: fix round 1/5 (2 addressed, 0 open; commits 2e52ba2..2caabfa). Red/green evidence: with
  where:{} the leak test failed showing 24 jobs from other accounts; restored, green. Test is real.
Task 4: complete (commits 46af2ca..2caabfa, review clean, 68 backend tests)
Task 5: review clean (spec ✅, quality approved).
Task 5: Ruling: the Important finding — useUser's getMe().catch(() => null) makes a 500/network error
  indistinguishable from signed-out and drops react-query retry — is REAL and from my brief. Deferring
  the fix to Task 8, which is already adding HTTP status to apiFetch errors; without that status the
  fix cannot distinguish 401 from 500. Carry into Task 8's dispatch. Cost if wrong: a backend hiccup
  mid-demo renders the signed-out nav instead of an error.
Task 5: minor (deferred): 'tryfit.userId' duplicated as a literal in lib/api.ts and STORAGE_KEY in
  hooks/useUser.ts — lib/ cannot import features/, so justified, but a rename breaks one silently.
Task 5: complete (commits 2caabfa..eeee508, review clean, 76 frontend tests)
Task 6: applied pre-flight ruling 1 — sign-in redirects to /try-on with a comment; Task 9 MUST flip
  it back to /dashboard in BOTH SignInForm.tsx and tests/account.spec.ts.
Task 6: implementer screenshotted the nav at Pixel 7 width, found labels wrapping to two rows, and
  hid labels below sm: with aria-label preserved. 61px single-row header confirmed.
Task 6: review found 2 Important:
  - hidden sm:inline applied to the whole <Link>, so below 640px both nav links were display:none —
    untappable and out of the a11y tree on the Android demo device. aria-label does nothing on a
    hidden element. The wrapping that prompted it was already fixed by whitespace-nowrap.
  - isLoading discarded, so a signed-in user saw the "Sign in" pill flash before the credit chip.
Task 6: fix round 1/5 dispatched — links visible at all widths (shrink, do not hide), loading
  placeholder instead of the signed-out state, plus tests/mobile/nav.spec.ts as a regression guard.
Task 7: implementer flagged a circular barrel dep — features/crop imports useObjectUrl from
  features/try-on, features/try-on imports CropModal from features/crop. Works now; will deepen as
  Tasks 8-9 cross the same boundary. Candidate fix: move useObjectUrl to shared/hooks/ (it is generic).
Task 7: plan defect (mine) — the WIDE_PNG test fixture is fully transparent, not red as the comment
  claims. Harmless for assertions; implementer used a real photo for visual verification.
Task 7: review spec ✅. Resolution confirmed preserved — cropToFile draws from croppedAreaPixels
  (native image coords), not preview size. That was the silent-degradation risk; it is clean.
Task 7: Important — circular barrel dep confirmed genuine (every other cross-feature import in the
  repo is one-directional; no import/no-cycle rule configured so lint cannot catch it). Fix: move
  useObjectUrl to shared/hooks/. Queued behind Task 6's fix — one implementation dispatch at a time.
Task 7: minor (deferred): confirm button disabled until onCropComplete first fires, no loading
  affordance in that brief window. Cosmetic.
Task 6: fix round 1/5 (2 addressed, 0 open; commits 073bd01..143b3b6, interleaved with 841b89e).
  Fix agent died mid-report (machine slept) but commit and tests landed; controller verified directly:
  no hidden classes on links, isLoading drives a skeleton, 87 tests pass.
Task 6: complete (commits eeee508..143b3b6, review clean)
NOTE: Task 7's report claimed 89 tests; true count at that commit was 85 (76+5+4). No tests lost —
  the agent miscounted. Verified by --list: 87 now (85 + 2 mobile nav).
Task 7: fix round 1/5 (1 addressed, 0 open; commits 841b89e..badf566). Cycle verified broken by grep;
  useObjectUrl now in shared/hooks/; count unchanged at 87 (pure move).
Task 7: complete (commits 143b3b6..badf566, review clean)
Task 8: review clean (spec ✅, approved). Reviewer verified from @tanstack/query-core source that
  mutation.start() resets error:null synchronously, so isOutOfCredits cannot stick true after retry —
  the failure mode that would have bricked the demo after the first paywall hit.
Task 8: deferred Task 5 fix landed correctly — useUser maps only 401 to null, rethrows the rest.
Task 8: minor (deferred): the product-page 402 path (PhotoTryOnPanel) has no automated coverage;
  structurally sound but untested.
Task 8: CARRY TO TASK 11 — pre-existing inline queryKey ['products','detail'] at
  features/merchant/components/CapabilityTable.tsx:68 violates the no-inline-keys rule. Not from this
  task. Task 11 touches /merchant; fold the fix in there.
Task 8: complete (commits badf566..68a1db2, review clean, 89 tests)
Task 9: pre-flight ruling 1 fully discharged — redirect flipped to /dashboard in SignInForm.tsx and
  both assertions in account.spec.ts, temporary comments removed. Verified by grep.
Task 9: deviations to assess in review — name ?? 'My Account' instead of email fallback, Plan row
  dropped from Profile (strict-mode duplicate), "Member since" shows an em dash because
  GET /users/me does not expose createdAt.
Task 9: review clean (spec ✅, approved). Reviewer disproved the signed-out redirect race — useUser is
  enabled:Boolean(getUserId()), so isLoading stays true for a signed-in user until /users/me resolves.
Task 9: minor (deferred): Try-ons tile shows String(history.length) with no loading guard, flashing 0.
Task 9: minor (deferred): Try-ons count reflects the backend's 24-job cap, not a lifetime total.
Task 9: SCHEDULED FOR TASK 13 — no mobile viewport test covers /dashboard (or the other new routes).
  Three mobile defects have already survived this suite (nav links display:none, header wrapping,
  camera stage). Add tests/mobile/ coverage for /dashboard, /integrations, /signin in Task 13.
Task 9: complete (commits 68a1db2..c52345c, review clean, 92 tests)
Task 10: Ruling: the reported "15px overflow at 390px, pre-existing app-wide" is a measurement
  artifact, not a defect. The mobile project runs Pixel 7 (412x915) with no persistent scrollbar and
  asserts overflow <= 1 — passing. The agent measured at a forced 390px viewport in desktop Chromium,
  where a persistent scrollbar takes ~15px and clientWidth excludes it. No action.
Task 10: review spec ✅, one Important — REST_API_SNIPPET documents -H "x-api-key: {API_KEY}" but no
  API-key auth exists (try-on uses optionalUser reading an unverified x-tryfit-user; apiKey is never
  verified). The REST card carries no mock notice, so it reads as real. Fix queued behind Task 11.
Task 10: Ruling: keep x-api-key in the snippet — it is the correct PRODUCTION contract and what we
  would build — but label the card honestly like the other three, stating the endpoint is real while
  key verification is not part of this build. Rewriting the snippet to x-tryfit-user would document
  the consumer identity header as the B2B integration, which is worse. Cost if wrong: a judge reads
  one extra caption.
Task 10: minor (deferred): ConnectPanel.tsx:55 casts path.id as StorePlatform unchecked; safe only
  because ConnectPanel is never rendered for 'rest-api'.
Task 11: complete (commits 2d23187..15d8ff4, 99 tests). Also fixed the pre-existing inline query key
  carried from Task 8's review — CapabilityTable now uses queryKeys.products.details(); grep confirmed
  it was the only call site.
Task 11: implementer reworded one clause of the brief's caption ("the connected store" -> "the store
  you connected") because the literal phrase collided in strict mode with the new "Connected store"
  eyebrow. Tested regex shape preserved. Accepted.
Task 10: fix round 1/5 dispatched — honest caveat on the REST API card.
Task 10: fix round 1/5 (1 addressed, 0 open; commits 2d23187..18df72f). REST card now reads "The
  endpoint is live. API-key verification is not part of this build." Controller verified text + count.
Task 10: complete (commits c52345c..18df72f, review clean, 100 tests)
Task 12: complete pending review (commit 104378e, 102 tests). Paywall -> /pricing now resolves 200;
  it 404'd from Task 8 until this landed.
Task 12: review clean (spec ✅, approved). All prices/quotas verified against the brief exactly.
Task 12: minor (deferred, FINAL REVIEW): neither PaymentsModal nor PaywallModal traps focus,
  autofocuses, or closes on Escape. PaymentsModal faithfully mirrors PaywallModal's existing gap
  rather than introducing it. One follow-up should cover both.
Task 12: minor (deferred): dialog markup duplicated between the two modals rather than sharing a base;
  they will drift if either changes.
Task 12: complete (commits 18df72f..104378e, review clean, 102 tests)
Task 13: mobile spec added (tests/mobile/account.spec.ts, 10 tests). It found 2 REAL defects on its
  first run — /signin Continue at 35px and /integrations Connect at 39px against the 40px floor, on
  the demo device. Exactly the class of bug that had been reaching review by screenshot only.
Task 13: visual check also found the three eyewear cards render as black plates in light theme (source
  photos shot on black) on the storefront — the first screen a judge sees.
Task 13: backend 68/68, frontend 108/110 (the 2 reds are the found defects). Seed verified:
  user: demo@tryfit.ai, 3 credits, empty history.
Task 13: fix round 1/5 dispatched — tap targets to min-h-[52px] on both buttons, consistent image
  plate on product cards in both themes. Tests must not be weakened to pass.
Task 13: fix round 1/5 (2 of 3 addressed; commits 104378e..e697aa5). Tap targets fixed and verified
  (mobile 23/23). The third fix — a dark plate on every product card — was REVERTED by the controller
  at 1bfd4e0 after rendering it: to keep three eyewear photos off a cream background it framed all
  eleven cards and letterboxed the garment photos, making the frames the loudest element in light
  mode. 110/110 still passed after the revert, so the treatment was never load-bearing for any test.
Task 13: Ruling: the eyewear photos stay full-bleed. Shot on black, full-bleed reads as product
  photography; framed it read as broken. Cost if wrong: three dark cards in the light storefront.
Task 13: complete (commits 104378e..1bfd4e0, backend 68/68, frontend 110/110)
FINAL: fix wave 1/1 (7 addressed, 0 open; commits 8652025..a654cd5). Re-review confirmed all seven,
  no new breakage. Two residual coverage gaps SURFACED to the author, not fixed (no second wave):
  - the storefront ProductModal paywall is correct by inspection but has no regression test; the
    fix report's "verified end-to-end" claim was overstated.
  - dashboard.spec.ts's stale-id test would still pass if clearUserId() were reverted, because the
    redirect fires off !user rather than off the id being absent. The test guards the redirect, not
    the storage clear.
FINAL: branch verified independently by controller — backend 68/68, frontend 112/112, tsc + lint
  clean both projects, working tree clean.
