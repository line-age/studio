# AGENTS.md: Studio's data (`src/data`)

`frontend/AGENTS.md` holds the rules for the whole app; this file adds the rules for this part.
Paths are written as in `frontend/AGENTS.md`: `src/...` is from `frontend/`; a bare
`panels/`, `map/`, `table/` or `widgets/` is under `src/screens/studio/`.

- Counts and statuses are derived in `src/data/derive.ts`, never stored or hard-coded.
  They read a section's `values` (one per claim row: the value and how many proposals
  wait), which is what store's list gives and what the sample's claims are reduced to
  by `claimValues`. Never `claims` for a count or a filter: they take a `ListedSection`,
  which has none, so the compiler refuses it.
- On store's data a section's claims, citations and proposed ends in full are its
  detail (`src/data/detail-store.ts`; plan `2026-11-21-001-feat-studio-store-light-loading`). Opening Studio reads the
  sections' rows, the links of the network and its lines: a handful of requests, none
  per section. The opening network is read at once (`src/data/open-store.ts`): which
  other networks store holds is asked only after that read, since those questions cost
  store as much as the list and held the screen back about 2 s (measured 2026-12-06).
  The map's code is fetched beside that read, not after it (`map/map-code.ts`), and so is
  the Agent conversation's (`panels/agent-conversation-code.ts`: the service's client, a
  chunk of its own the sample never loads). The table's code (`table/table-code.ts`) and the US state outlines
  (`loadStateOutlines` in `src/data/us-states.ts`, which `loadNetwork` waits for) come
  the same way; tests and Storybook load both before they run. On store's data that read starts while
  `SessionGate` still asks who is using Studio (`StudioLoading`), never after; nothing read
  shows before there is a session. Until the network is in, the screen's frame is drawn
  with each region's skeleton where its content will be, the same size, so nothing moves
  when it comes (`Frame busy`: the Agent's head, thread and a disabled box, the list's
  heading and eight rows, the table and the right panel if open, a pulsing trail step
  when the link names a section); the pulse stops under reduced motion. A section's detail is read when something needs it
  (`useSectionDetail`: the opened section, its claim, the citation pop-up, the Agent's
  inbox when it opens), several sections per request. While it is read, the value
  shows and only the sources pulse (shadcn Skeleton); nothing reads Unknown because it
  is not read yet. A failure says so in that panel only, with Try again. After a write
  the network is read again and kept details stay shown until read again. The sample
  holds every section's detail already. `to-network.ts` words the list's values and
  the detail through the same functions; a test checks they agree on answers store itself
  recorded (`src/test/store-recorded.json`, invented data; re-record with store's
  `test_record_answers_for_studio` after a change to its reads).
- A claim a section has through a confirmed link (store's scope: a line traced as gone
  a person matched to it, the section it was split from) is its history, never a
  merge: each citation of it carries `inheritedFrom`, and the claim detail says where
  it comes from.
- Writing (plan 005). `src/data/store/write.ts` is the frontend's only place for store's
  write shapes: pure bundle builders (`placeBundle` makes a pipeline, adds to one, moves
  and removes: the membership left is rejected, the new one confirmed, in one bundle;
  `decideMembershipsBundle`; `mergeBundles` sends several parts as one), the reviews, and
  refusals in words (`WriteError`: "Couldn't save. Nothing was changed." and the reason,
  kept apart as `reason`; nothing a person reads names store). A person's typed values
  are a bundle part (`editsBundle` in `write-edits.ts`), for a section or a pipeline's
  Name, Owner and Operator (`PIPELINE_KEYS`), cited to the "Studio edit" source. Every
  new row has an external key from the action's key, made when the person presses it, so
  a retry makes nothing twice. `src/data/changes.ts` holds every change as one type
  (`Change`: `place`, `members` for a pipeline's sections added and removed in one save,
  `edit-pipeline`, and the decisions): `applyChange` makes it in memory on the sample (tests, demo),
  `sendChange` sends it to store; `change()` on the data provider picks one and, on
  store, reads the network again once store answers. Nothing shows as done before that.
  A section is in one pipeline for its whole life: leaving one says it was wrong.
  `move-lines` replaces the lines of several sections: store takes each as a correction of
  the current claim, all or none. A
  proposed pipeline is decided whole; a confirm leaves a section already in another
  pipeline where it is, with its proposal (D2).
- `src/data/store/to-network.ts` is the only place that knows store's shapes. It shows
  accepted claims as cited values, candidate claims as proposals and everything else as
  Unknown. A `line` is a pipeline: a section is in it once its `part_of` link is
  confirmed, and a proposed `part_of` link is a proposed membership that changes
  nothing. A pipeline's name, owner and operator are the line's own accepted claims,
  one row per claim, each with its period. A section's own owner, operator and name
  are its rows; with none it reads its pipeline's (`fromPipeline`), and an own value
  that is not the pipeline's is marked (`factRow` in `src/data/facts.ts`; the owner,
  2026-11-29). It keeps each claim's id and the period it holds for, and each citation's
  role and, for a map, the date the map is as of; a map reading's locator in store is
  the trace file, so it is kept apart as `file`. It never changes a section because of
  an end store only proposes. In the list the one person named is a section's tracer
  (the owner, 2026-11-19); a section's detail names who found, accepted or set each
  claim, for Details and History only (`ClaimEntry`; the owner, 2026-11-29); the proposer
  of a link is kept only when it is a tool. Keep it pure and test it with invented
  answers (`src/test/store-payloads.ts`, `src/test/fact-payloads.ts`).
- A section's facts (studio#21, Figma section 30, `563:24267`; plan
  `2026-11-29-001`). One row per fact, as today; its value is what holds now: the
  latest accepted claim (in force latest, then written last), or every owner together
  (store's cardinality, from the rules file). A warning icon after the value
  (`WarningMark`, in the text colour) marks two claims of a one-at-a-time fact whose
  years overlap or are missing, and a section's own name, owner or operator that is
  not its pipeline's; pointing at it says why in one sentence, which is also its
  spoken label. Years that follow each other are history:
  no mark. A fact a section has one value of for its whole life (diameter, by the
  rules file's `fixed_for_life`) follows store instead: two sizes that differ in the
  base unit are marked whatever their years, 10 in and 254 mm are one size, and a size
  with no unit is not compared. The rules are pure, in `src/data/facts.ts`, and the list and the detail word
  a row through them, so the two never disagree. Build date has no claims of its own:
  it is read from accepted status claims (`buildDateOf`): "1939 to 1940", "Under
  construction in 1939", "In service by 1940"; never from a status store's list gives
  a map's date for. The sample's sections get the same rows when the file is read
  (`withDerivedRows` in `schema.ts`).
- Which map scans can be shown is `src/data/scans.ts`: one index, read once per page and
  keyed by the map source's `identifier`. No index, or one that does not fit, means no
  scans, never an error; only a read that got no answer is tried again on the next call.
- Evidence is worded in `src/data/evidence.ts`, nowhere else: the role ("Shown on",
  "Not on", "States"), a map's date ("1953 edition, as of 31 December 1953"), a period
  (`formatValid`: "by August 1929", "between 1929 and 1931") and a proposed end or cut.
  No date reads as a bare build year.
- A map only says a line was drawn. Store's status "operational", cited to a map that
  shows the line, is worded "Shown by <the map's date>"; Studio never says
  "Operational" on a map's word.
- A line traced as gone (a removal in store) is never a section: it is in no list and
  no count. A proposed `same_as` link to one is a proposed end, shown as a proposal on
  Last seen; a proposed `overlaps` link is a proposed cut, shown on Geometry
  (`section.proposedEnds`, Figma `211:8081` and `211:8327`). Each says what is proposed,
  by which tool and the score, and counts toward "Proposals waiting". While that
  claim is open the map draws the line traced as gone, dashed. A proposed end would be
  decided in the Agent's inbox, which is switched off, so for now neither a proposed end
  nor a proposed cut has a button anywhere (store would take a confirm of a cut with its
  default cut). Last seen stays Unknown until a person confirms the link in store; then it is
  cited to both maps (Figma `213:8036`).
- Status (Not started, In progress, Sufficient, Done) is computed in
  `src/data/status.ts` from the claims and the rule, never stored. The rule is the
  network's own, not a setting (`requiredFor`: its size fact and when it was built), and
  never holds Owner, Name or Operator (the owner, 2026-11-13; kept by studio#21, R21).
  A proposal waiting is a mark ("Proposals waiting"), not a status. An attribute looked for and
  not found stays Unknown (the owner, 2026-11-13).
- **Lengths are measured in km and said in the person's unit** (the owner, 2026-12-21):
  miles unless they choose kilometres, in the account menu ("Lengths in"), kept in this
  browser (`studio.length-unit`; `screens/studio/units/length-unit-store.ts`). Only words
  change: a route's length, the Length filter, a filter row's numbers and a link's `len`
  stay km, and so does what goes to the Agent (`across_km`, the chips in `looking.ts`).
  The words and the conversions are in `src/data/length-unit.ts` and nowhere else; a
  function that words a length takes the unit and reads km when given none, which is
  how every test but `units/length-unit.test.tsx` runs (`src/test/setup.ts`). A filter
  fact typed in another unit than it is kept in says so with `perUnit`. The scale bar
  runs in ft then mi. What the Agent itself writes (an answer, a widget's figures) is
  still km: the Agent is not told the unit yet. A stated size keeps the unit its source
  gave (a diameter in inches).
- A section's states (State filter) come from its line and the Census outlines in
  `us-atlas` (`src/data/us-states.ts`), worked out when first asked. Where a line lies
  is not a claim and needs no citation. Company counts a section's own Owner claim as
  well as its pipeline's owners.
