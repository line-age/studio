---
title: Fix the review's findings, one pull request each
type: fix
status: active
date: 2026-12-24
---

# Fix the review's findings, one pull request each

From a review of `main` at 31d039f0. Each fix starts with a test that fails for the
finding. Code that has to be reshaped first is a "Refactor: ..." commit of its own.
($) marks a change to the prompt or the tools: its recordings go stale, and recording
again is paid, so it is asked for each time.

## Wave 1: wrong or unsafe today

- [x] **1.** backend: the from-Studio check on sign-out.
- [ ] **2.** agent: tracked outside this file.
- [ ] **3.** agent: tracked outside this file.
- [ ] **4.** agent: web-search cap recomputed on each paused-turn continuation; stop check between.
- [x] **5.** agent: prose check binds a value to its feature and attribute; question words and ids out of the number pool.
- [x] **6.** agent: "unknown" claim checked whatever the phrasing, also with several things asked.
- [ ] **7.** frontend: First seen is Unknown with no sheet cited (group, filter, column).
- [ ] **8.** frontend: unreadable answer is its own state with its own words; failed thread read shown.
- [x] **9.** frontend: one open-fact field; map and Details read it; tests assert what shows.
- [ ] **10.** frontend: link with no score reads Unknown.
- [ ] **11.** frontend: partial write says what was written (claim rejects, correction's two calls).
- [ ] **12.** agent evals: exit non-zero when nothing judged.
- [ ] **13.** agent evals: B55-016 to 030 get a `must`.

## Wave 2: rules not held

- [ ] **14.** backend: response headers set once (CSP, nosniff, frame-ancestors, HSTS, referrer). List map and tile hosts first.
- [ ] **15.** backend: test `Secure` on session cookie over https.
- [ ] **16.** backend: GitHub addresses https unless localhost.
- [ ] **17.** infra: backend and frontend base images pinned by digest.
- [ ] **18.** frontend: map style id from config.
- [ ] **19.** agent: Refactor `answer()` into route, read, draft-and-check, assemble. Before 20, 21, 23.
- [ ] **20.** agent: greedy view and change patterns fall through to the model; review's sentences as tests.
- [ ] **21.** agent ($): one path for set-a-value; `edit_offer` out of prompt and draft. Code already reads a set of any fact; the model's path only catches wordings code misses, with weaker value checks.
- [ ] **22.** agent ($): slot kinds out of draft, or their rules ported to prose; `AGENTS.md` matches.
- [ ] **23.** agent: one model-call budget per question.
- [ ] **24.** agent: pipeline facts defined once in `value_rules`.
- [ ] **25.** agent: each cite fact carries its own bundling, compare, words; fallthrough raises.
- [ ] **26.** agent: web source cache capped; body streamed under the limit.
- [ ] **27.** frontend data: pipeline facts and not-editable list from rules file, one module.
- [ ] **28.** frontend screens: waiting-row fields, finding title, lacking filter from the catalogue.
- [ ] **29.** agent + frontend: `not_found` and read counts as fields; frontend stops matching words.
- [ ] **30.** store: refusal `code` on 409s. Then 31.
- [ ] **31.** frontend: save refusals keyed on store's code; typed errors from `write-edits`.
- [ ] **32.** frontend: build date span on the row; filter stops parsing words.
- [ ] **33.** frontend: worked-out facts in one table.
- [ ] **34.** frontend: one map-only rule for sample and store.
- [ ] **35.** frontend: one clear-view; scope folded into chosen.
- [ ] **36.** frontend: question read back through zod.
- [ ] **37.** frontend: Refactor: store key on claim values; label a function of key.
- [ ] **38.** frontend: history entry recorded where the change is made, removed on Undo.
- [ ] **39.** frontend: sample Undo applies the inverse change.
- [ ] **40.** frontend: key handlers respect handled keys.
- [ ] **41.** frontend: Copy and Ask again removed.
- [ ] **42.** frontend: camera read only by scale and zoom parts; measure before and after.

## Wave 3: dead weight and tests

- [ ] **43.** frontend: test-only exports in `data/` deleted with their tests.
- [ ] **44.** frontend: 19 unused components and the source card deleted, with stories.
- [ ] **45.** frontend: dead store setters, `layers`, `inboxAsked` deleted.
- [ ] **46.** frontend: Refactor: `derive.ts` split (after 43).
- [ ] **47.** frontend tests: screen tests assert the screen, not store state (27 files; after 9).
- [ ] **48.** tests: timing tests wait on events (agent 3 files, backend 2).
- [ ] **49.** frontend: freeze snapshot deleted, if widgets-in-chat plan is finished.

## Unresolved questions

- 49 PRs as listed, or fold same-file pairs (3+26, 5+6, 12+13, 43 to 45)?
- Slots or prose: which is the rule? `AGENTS.md` says slots, prompt says prose (PR 22).
- PR 20: narrow the patterns (free), or move them to a model tool ($)?
- Crashed eval case counts as failed? README says "not checked" on purpose.
- Who reviews cases to `person` so the regression gate can fire, and how many?
- Mapbox style: org account to move it to?
- Headers in backend or at ingress? CSP report-only first?
- PRs 35, 44, 45: now, or left to the redesign that removes scope and those parts?
- Store PR 30: OK to open in line-age/store?
- Which PRs open first, and how many at once?
- Drop the latent and low ones (7, 10, 13, 16, 36) or keep as small PRs?
