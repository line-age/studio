---
title: Any attribute of the attribute table, never diameter only
type: refactor
status: draft
date: 2026-12-19
---

# Any attribute of the attribute table, never diameter only (plan 2026-12-19-001)

The owner, 2026-12-19: "it should work with any attribute from attribute table", and
"widget should be very universal and reusable, and then model should create a structure
of it with the data we have". Measured on `b1f63e4` (branch `feat/agent-in-chat`, #92).

Revised 2026-12-19 after review (see Change log): two parts, A1 is a behaviour change,
Studio's inventory added, part 2 waits for an eval baseline.

## Goal

Studio and the Agent treat every attribute of the attribute table alike. A new attribute,
or a network with other facts, needs no code change. Every widget is designed by the
model from the data there is; code fills every value.

## Today

- **Store** (main): `/sections?include=summary` gives every attribute's accepted cited
  claims with value, number, unit and dates. Enough to read value, unit and "disagrees"
  for any attribute. Its list also carries three diameter-only columns (`diameter`,
  `diameter_unit`, `diameter_conflict`, store #21).
- **Studio, general:** `facts.numberOf`, `contradiction`, `shownValue` read any quantity
  by the rules file (`attribute-rules.json`). The filter builder lists every rule
  (`fact-catalogue.ts`).
- **Studio, one size fact per network, not any attribute:**
  - `network-words.ts`: each network has one `size` (Diameter, Voltage). A network with
    two quantities (road: gauge and lanes) cannot be said.
  - `to-network.ts` `ATTRIBUTES`: a typed list of a section's rows.
  - `to-network.ts` `keptDiameter`: store's diameter columns override Studio's reading
    (decided 2026-12-13, `3fe8b62`: "store's own diameter and conflict win").
  - `filters.ts` and `studio-store.ts`: the `diameters` filter and its place in the
    address (`url-state.ts`).
  - The Studio and Agent contract: filter keys `diameter` and `company`
    (`screen-commands.json`, `answer.ts:254`), a finding's `attribute` (owner, diameter,
    built; `answer.ts:103`), the finding card's titles (`agent-finding.tsx`).
- **Agent, general:** `show` (the model designs, code fills); `find_sections`' `where`
  (any fact, any comparison, units, disagree); `network.attributes_for`.
- **Agent, specific:**
  - Typed lists, not all the same list: `network.LACKABLE`, `context.GAP_ATTRIBUTES`,
    `together.ATTRIBUTES` (name, owner, operator, diameter); `leads.ASKED_FOR` (another
    order); `context.COMPARED` (no name, on purpose); `section_card.CLAIMED` (owner and
    diameter only); `fact_history.LABELS`; `read_flow._KEY`;
    `store_client.ATTRIBUTE_KEYS` and `schemas.py:234` (copies of the registry).
  - Diameter code: `Section.diameters` and `sizes_disagree` (store's columns, decided
    2026-12-12, `b76e541`); `find_sections`' `diameter` argument beside `where`;
    `diameter_named`; `counts.py:56`; `view_flow.py:663`; `render.EDITABLE`.
- **Widgets code attaches, not the model:** the section card (every attached section),
  the fact timeline (`answer.py:348`), `find_sections`' gaps table and found-by-value
  table. Plan 2026-12-15-001 KTD6 and KTD7 kept the first two on purpose.
- **Cite's three facts** (owner, size, year built): `Finding.attribute`, `cite_input`,
  `cite_flow`, `store_writer`, `context.search_gaps`. Cite searches only these: a list
  is right, in one place.
- **Evals:** no recordings on this branch or main. Nothing model-facing can be judged
  for free.

## Key decisions

- KTD1. **The rules file is the one list.** Lists in Studio and the Agent are read from
  it (`value_type`, `feature_kinds`, `networks`, `cardinality`, `base_unit`,
  `fixed_for_life`). Where a list differs on purpose, the difference is named, not typed
  again (compare leaves out name; status is read as when built).
- KTD2. **Read from the claims now; no store change.** Studio and the Agent read value,
  unit and "disagrees" for every attribute from the summary's accepted claims. Store's
  diameter columns are no longer read. This reverses `3fe8b62` and `b76e541` for
  diameter. A parity test holds Studio's and the Agent's reading equal on one sample,
  and equal to store's diameter flag where store sends it. When store sends its own
  reading for every attribute, both move to it (owner question 2).
- KTD3. **One reading per attribute in the Agent**: `Section.value(key)`,
  `Section.disagrees(key)`, `Section.num(key)`. A quantity is found in any unit the
  rules file lists ("10 in", "254 mm", "345 kV"). `find_sections`' `diameter` argument
  goes: `where` says it.
- KTD4. **Studio: quantities of a network, not one size.** A network's quantity facts
  come from the rules file; network words keep only how each is said. The `diameters`
  filter becomes a filter-builder row, as every other fact already is.
- KTD5. **A label for every attribute.** The rules file has no words. A label is the
  network's words where they exist, else the key said plainly ("flow direction"). No
  new field in the rules file.
- KTD6. **Defaults stay, built as designs** (the owner, 2026-12-19: "ok great"). Code
  keeps attaching the section card, the fact timeline and the two tables, so they
  always appear and cost no model step. Each stops being a builder of its own: it is a
  `show` design code issues ("facts of this section, rows from the rules file"), through
  the one general builder. The model may replace or add to a default with `show`, as a
  drawn widget already replaces the finding tool's own. Search on the first Unknown cite
  looks for stays code's action.
- KTD6b. **One network, always** (the owner, 2026-12-19). A question is read in the
  network chosen at the top and no other; that holds today (`test_one_network.py`).
  Helpers that take "no network" and fall back to every network's facts
  (`attributes_for`, `lackable`, `stated_facts`, `filters.for_network`) require a
  network instead.
- KTD7. **Contract changes ship so either side may be released first**, as F34 did: a
  new key is added beside the old, the old removed in a later release.
- KTD8. **The prompt change needs a before and an after.** One paid eval recording
  before A9; the same cases after. Asked for with its cost; nothing runs without the
  owner's yes. A8 changes no prompt and no tool the model sees: it is checked for free.
- KTD9. Freeze first. A commit that changes no behaviour says "Refactor:" and leaves
  every frozen case; a commit that changes behaviour re-records only the cases it means
  to, and names them.

## Part 1. Any attribute, checked for free (one commit each)

- A0. **Freeze.** Done (`7dc5c25`): 43 cases, gas and an electric twin. To add: Studio's
  rows from a summary holding every rules-file fact, and its filters.
- A1. **The Agent's lists read the rules file.** A behaviour change, not a refactor.
  `value_rules.stated_facts(network)`; lacking, gaps, compare, leads, together, the key
  check. Gas cases untouched. Electric re-recorded on purpose: lacking voltage is found;
  "the diameter is not known" of an electric section goes. The network is required
  (KTD6b). Done 2026-12-20: six electric cases re-recorded, gas unchanged; `lacking
  voltage` finds 18 of the 20 electric sections.
- A2. **Refactor: cite's three facts in one place.** No case changes. Done 2026-12-20:
  `cite_networks.CITE_FACTS` (cite's name, the finding's word, the offer's words, the
  words that ask for it); `TO_CITE`, `WORDS`, `_WORDS_FOR` and `_OFFER_WORDS` read it.
- A3. **The Agent: one reading per attribute** (KTD3). Find, filters, counts, the view
  flow. Tests: voltage on the electric twin; operators that disagree; 254 mm found as
  10 in. Done 2026-12-20: a quantity is compared in its base unit (406.4 mm finds 16
  in); store's diameter columns are no longer read; the found table's column is the
  fact asked, not Diameter; "voltage is 20 kV" no longer sets Studio's diameter
  filter (a bug); the score recounts a quantity in any unit and any lacking fact. The
  `diameter` argument stays in the tool, read as `where` diameter is: removing it
  changes what the model sees (`test_model_view_freeze`), so it moves to A9 (KTD8).
- A4. **Studio inventory.** Every place Studio says one size: listed with what each
  becomes, in this plan, before any is changed. Done 2026-12-20 (on `0eca9dd`), below.

  Reading (A5):

  | Place | Today | Becomes |
  | --- | --- | --- |
  | `to-network.ts` `ATTRIBUTES` | Name, Owner, Operator, the two size facts, Status, worked-out rows | The rules file's stated facts of the network, then Status and the worked-out rows (KTD1, KTD5). Gauge and lanes get rows. |
  | `to-network.ts` `keptDiameter`, `client.ts` `diameter*` columns | store's diameter columns win for diameter | Dropped: read from the claims (KTD2), as the Agent does since A3. |
  | `schema.ts:332` `numberOf` | a number only for a size fact | Every quantity of the rules file. |
  | `derive.ts` `diameterOf`, `claimRowOf`, `fact === "size"` | the size row found through the network's words | Any fact by its key; `size` kept as an alias for old addresses (KTD7). |
  | `network-words.ts` `size`, `SIZE_FACTS` | one size per network, with its words | Words only: how each quantity is said (`Diameter`, "inches"). Which facts a network has comes from the rules file. |
  | `fact-edit-kind.ts:33` | the usual unit, for the size only | The rules file's base unit, else its one unit. |

  Filters and the contract (A6):

  | Place | Today | Becomes |
  | --- | --- | --- |
  | `filters.ts` `diameters`, `studio-store.ts` `setDiameters`, `derive.ts` `criteria.diameters` | its own chip and criterion | A filter-builder row on the fact (`is`, values). |
  | `url-state.ts` `d=` | the address keeps the sizes | Read into a builder row; written as a row. Old links still open. |
  | `studio-screen.tsx:763` | clears sizes on a network with none | Gone with the criterion. |
  | `view-change.ts:323`, `answer.ts:254`, `screen-commands.json` `diameter` filter | the Agent's legacy size filter | Kept beside the row the Agent already sends (A3), removed a release later (KTD7). |
  | `answer.ts:103`, `agent-finding.tsx:58` | a finding is owner, diameter or built | Widened when cite searches another fact; cite's three stay today (A2). |
  | `chat-conditions.ts` `isSize` | names the size fact in a chat condition | Every fact by its label and unit, from the catalogue. |

  Where one fact is shown on purpose (owner decides, not changed by A5 or A6):

  | Place | Today | Question |
  | --- | --- | --- |
  | `status.ts` `requiredFor` | "sufficient data" needs the size fact and a build date | Which facts count on a network with two quantities (road)? |
  | `section-details.tsx:88`, `set-summary.tsx:65`, `:134` | Details and the set summary list Owner, Operator, the size | Every stated fact of the network, or this short list? (open question 4) |
  | `agent-colour.tsx:100`, `colour-by-widget.tsx`, `use-chat-colouring.ts` | "Label each line with its diameter" | Any quantity, or the first? |
  | `help/steps.ts` `size.word`, the tour | the tour says "diameter" or "voltage" | Stays one word: the tour shows one example. |
- A5. **Studio: rows and reading from the rules file** (KTD4, KTD5). `ATTRIBUTES` from
  the rules file plus the worked-out facts; `keptDiameter` dropped; the parity test
  (KTD2). Tests: two disagreeing operators and a size in mm both show the mark; a road
  sample with gauge and lanes shows both rows.
- A6. **Studio: the `diameters` filter and the contract keys** (KTD4, KTD7). The filter
  as a builder row; old addresses still open; filter key and finding attribute widened
  with the old kept.

## Part 2. One builder for every widget, and what the model is told

- A7. **Refactor, then the change: defaults as designs** (KTD6). Freeze the card, the
  timeline and the two tables as drawn today. Refactor: each is issued as a `Design`
  through `widget_design`, drawn the same. Then the change: the card's rows are the
  rules file's facts for the network (today Owner and Diameter only). No prompt or tool
  description changes: checked for free.
- A8. **Baseline.** Record the evals once, paid, on the owner's yes.
- A9. **The prompt reads the attribute table.** With it, `find_sections`' `diameter`
  argument goes (from A3). The network's facts written into the
  prompt from the rules file. How to design a widget goes in the `show` tool's
  description, not a skill the model fetches: no extra step per drawing. Measured
  against A8.
- A10. **Cleanup.** Freeze retired. A test fails on `diameter` outside the rules file,
  network words, cite's facts and fixtures. Changed 2026-12-20: the freeze is retired;
  the guard waits. 47 source files still name diameter, many as diameter-only logic
  (see the change log), so the guard needs a sweep first; an allow list of them would be
  the baseline file the workspace rules refuse. The sweep and the guard: the owner's call.

## Part 3. The sweep: nothing diameter-only left, then the guard (the owner, 2026-12-20)

Where "diameter" may stay: the rules file (both copies), the network words (Studio's
`network-words.ts`, the Agent's `help_words.py`), cite's facts (cite looks for owner,
diameter and build date: `cite_networks`, `cite_input`, `cite/`, `store_writer`'s
proposal, `search_gaps`, the finding's enum and card) and invented fixtures and samples.
Everything else reads the network's facts from the rules file (`stated_facts`,
`fact_label`). Free until S7.

- S0. **Freeze** (tests only), on gas and electricity, through the flows: what the chat
  offers to set, whose history it reads, what it colours by, the old `diameter` filter
  from an answer (Agent and Studio), and what the prose and grounding checks catch. Done (`95c0231`).
- S1. **Refactor: one place for a network's fact words.** Words that name a fact ("size",
  "pipe size", the fact's label and key) from the rules file, `size` to the network's
  quantity; `read_flow`, `view_flow`, `prose`, `grounding` read it. Gas unchanged; S0
  untouched. Folded into S2 (`7d62f8e`): there was no shared shape to refactor first, so the words were built where S2 needed them (`fact_words`, `words_pattern` in `value_rules`).
- S2. **History of any fact.** `fact_history`'s labels and `read_flow`'s facts from the
  rules file: "who set the voltage" works on electricity. Done (`7d62f8e`).
- S3. **Colour by any fact.** `view_flow`'s Colour by words and its "I can colour by"
  line from the network's facts. Done (`c9aa64a`); Studio's Colour by tabs were keyed `size` and doubled Diameter when the Agent sent `diameter`: fixed in the same commit.
- S4. **Set any fact from the chat.** `EDITABLE` and `change_flow` take the facts a
  section's Edit form takes (Studio's rules file), each value read by its own rule
  (units from the rules file, not inches and mm by hand). Studio's change card checked
  for any attribute. Done (`f1e5594`).
- S5. **One filter for a quantity.** `set_filters`' `diameter` becomes a fact and a
  value (contract change in `answer.schema.json` and Studio's `answer.ts`). `network.py`'s
  legacy mapping and `diameter_named` go. Done (`e321515`), changed: the key is `size`, the
  network's quantity read by its own rule; Studio reads no old `diameter` (see the change
  log).
- S6. **Checks on answers.** `prose`'s "no known ..." and `grounding`'s attribute words
  from the network's facts. Done (`026b722`).
- S7. **Done** (`add0378`). **What the model reads.** `render.py`'s capability lines, `system.py`'s edit_offer
  and the composer examples say "a fact listed for this network". With S4 and S5 this
  changes what the model sees: one paid eval for S4, S5 and S7 together, on the owner's
  yes, with its cost first.
- S8. **Done** (`95f914b`, `1d1244a`). **Guard.** A test fails on `diameter` in Studio or the Agent outside the places
  above; comments reworded; Studio's `diameterOf` named for what it is (any size fact).
  Planted once to see it fail. S0's freeze retired, coverage measured with and without.

## Verification

- `pnpm check` and `agent/scripts/check` after each unit.
- Line and branch coverage of the changed files.
- By hand on the local store: operators that disagree show the mark; "10 in" and
  "254 mm" find the same sections. The same on the electric sample with voltage.
- Part 2: the eval cases before and after, on the owner's yes.

## Open questions (owner)

1. Decided 2026-12-19: defaults stay, built as designs (KTD6).
2. One rule for "disagrees": read from the claims in Studio and the Agent (this plan),
   or store sends its reading for every attribute (one rule; needs store #21 widened and
   merged)?
3. Withdrawn 2026-12-20: "any attribute, the rules file decides" answers it; nothing
   is built for road beyond what any network gets.
4. Withdrawn 2026-12-20: the rules file's order, as Details (built in A7); the same rule
   answers it.

## Change log

- 2026-12-20: S7 and S8 done, free. S7: the capability lines, edit_offer's instructions and the composer's do-examples say "size" or fill the network's own fact; voltage asked of a line gets the section-only line. Studio no longer reads `contract/composer-examples.json`; only an Agent test does. S8: the attribute enum is built from the rules file (same 14 keys); cite's finding facts moved to `answer/finding_facts.py` and Studio's `finding-facts.ts`, so `answer` and `worked_out` import no flow; `search_gaps` takes cite's facts from its caller; the nearby sentence and the tools' text read the network's facts. Studio's `diameterOf` had no caller outside tests: deleted, and its two tests now check the filter itself. The guard (`tests/unit/test_any_network_guard.py`) lists its allowed places by reason (the rules file, a network's own words, cite's facts, invented samples); planted once in an Agent and a Studio file, it failed on both. S0's freeze passed and was retired: removing it loses no line or branch in the 22 Agent files changed. Merged the evals-audit branch (`1b6705c`, evals/ only). Checks: `./scripts/check` 2,196 passed, 1 failed (the known recordings test); `pnpm check` 2,514 of 2,515, the one a MoreButton story that passed when rerun alone. The re-record: all 134 cases stale, 144 questions, about 444 calls, nine runs under the 50-question and 60-call caps; waits for the owner.
- 2026-12-20: S0 to S6 done, free (`95c0231` to `dfd542f`). Each re-recorded S0's freeze on purpose and read the diff case by case; gas changed only where meant. S1 folded into S2 (no shared shape existed to refactor). S3: the Agent sends a fact's own key (`diameter`, `voltage`), not `size`; found and fixed, Studio's Colour by tabs doubled Diameter for it. S4: the chat sets any typed fact a section's Edit form takes on its network (voltage on electricity; a diameter on electricity is refused with what can be set), units read from the rules file (in, mm, kV). S5 changed from the plan: the filter key is `size`, not "a fact and a value", since every setting already carries its row (fact, comparison, values) and Studio uses the row first; only the legacy `filter`/`value` pair goes. Corrected: the plan said Studio keeps reading an old `diameter` from a saved thread; the catalogue is not on `main`, so no saved thread outside this branch's local use holds one, and it is dropped. S5 changes text the model reads (`set_filters`' description names `size`), so `test_model_view_freeze` moved and the 133 local recordings are stale until S7's paid re-record. S6: the prose check catches "no known voltage" on electricity; the attribute-word check reads every network's quantities, so "voltage" beside a diameter claim is now caught on gas and "diameter" beside a voltage claim stays caught on electricity. Checks: `./scripts/check` 2,181 passed, 1 failed (the known recordings test); `pnpm check` passed, 334 files, 2,515 tests.
- 2026-12-20: Part 3 planned (the owner: "yes" to the sweep; A9's eval stays skipped). Corrected from the A10 entry: `store_writer`'s diameter branch and `context.py`'s `search_gaps` are cite's facts (cite looks for owner, diameter and build date), so they stay. Open questions 3 and 4 withdrawn: the owner asked why they were asked; "any attribute, the rules file decides" answers both.
- 2026-12-20: A10 in part. Retired the plan's four freezes (Studio `any-attribute.frozen`, `sizes.freeze`, `quantity-columns.freeze`; the Agent's `test_any_attribute_frozen` and its JSON), after they passed one last time on the change below. `test_model_view_freeze` stays: an earlier plan's, it keys the recordings. Coverage of the files this plan changed, measured with and without them: the Agent lost nothing (20 files); Studio lost four branches on two files, each now held by a test that says the behaviour (a First seen year row keeps nothing without the editions' years; a size whose sources disagree groups under its words), so 0 lost. `looking.ts`'s `size` row mapping and its argument removed: every way in turns `size` into the network's key first. The guard not built: outside the rules file, network words, cite's facts and fixtures, 47 source files name diameter. Diameter-only logic among them: the chat's edits (`change_flow`, `store_writer`, `EDITABLE`), the facts a section lacks (`context.py`), history labels (`fact_history.py`), `read_flow`'s size, `view_flow`'s colour sentence and size words, the legacy `diameter` filter (`network.py`, `filters.py`, Studio `view-change.ts`), the prose and grounding checks, and text the model reads (`render.py`, `system.py`); the rest are comments and examples. Several change what the model sees. A9's eval: skipped (the owner, 2026-12-20: "wait why, skip that"); A9 is unit tested, not measured on the model.
- 2026-12-20: A9 built (`656798a`), its eval not yet run. Every question ends with the network's facts from the rules file (`facts_line`: gas diameter in in or mm, electricity voltage in kV, road gauge and lanes); `find_sections` loses `diameter` (a size is a `where` rule, the same row); the tool descriptions and the system prompt no longer name diameter as the size. All 134 recordings are stale. Found, left as contracts with Studio (KTD7), not A9: `set_filters`' `diameter` filter (`screen-commands.json`) and `edit_offer`'s sections taking diameter only (`EDITABLE` in `render.py`).
- 2026-12-20: A8 done for free, changed (the owner, 2026-12-20: merge the gate branch and go on). `fix/agent-gate-and-eval-checks` merged into this branch; its 133 live recordings (Sonnet 5.5, recorded 2026-12-20 for the evals audit) fit this branch's prompt and tools, so A1 to A7 changed nothing the model sees and no paid run was needed. Replay on `3849b0f` plus the merge: 133 judged, 100 pass, 33 fail, 9 untrue statements (B01-002 B01-003 B05-001 B20-001 B30-003 B39-001 B41-010 B50-001 B56-007, the audit's open Agent faults). `baseline.json` is not moved: the tool refuses a baseline while an honesty count is above 0. This list is A9's before; A9 is judged case by case against it. Failing: B01-002 B01-003 B02-008 B05-001 B20-001 B24-001 B25-001 B26-001 B30-003 B31-005 B31-015 B36-007 B38-002 B38-005 B38-008 B39-001 B39-006 B40-003 B40-007 B41-001 B41-002 B41-010 B43-001 B44-003 B44-005 B44-006 B44-009 B44-014 B47-002 B48-004 B50-001 B55-012 B56-007. Found: `tests/evals/test_suite.py` (a dry run's call estimate) fails while recordings sit in `evals/recorded/`; they are local and untracked, passes without them.
- 2026-12-20: A7 changed and done in part (the owner, 2026-12-20: "Universal facts first"). Found: the four defaults are built from a section's full detail (sources per fact, the Pipeline row, Last seen's gone year, Built from the status), which the general builder does not read; routing them through it is a large refactor with no visible change. Done now: the section card's fact rows are the rules file's facts for the section's network, less name (the title): gas Owner, Operator, Diameter; electricity Owner, Operator, Voltage; road Owner, Operator, Gauge, Lanes. Found and fixed: on electricity the card read "Diameter Unknown" beside a cited voltage. Card freeze re-recorded with the diff read case by case. Not done, a later unit: the card, the timeline and the two tables issued as designs through the builder (KTD6), when the model needs to redesign one.
- 2026-12-20: A6b done (one column per quantity). The table's quantity columns come from the rules file, keyed by its own name: gas Diameter, electricity Voltage, oil Diameter (none before: its words had no size), road Gauge and Lanes; the builder and Group by read them. `size` is turned into the network's quantity where it arrives (`factKeyIn`): old links (`d=`, `r=size`, `o=size`, `g=size`), the older Agent's `diameter` setting (`planFiltersIn`), colour by size, column widths kept under `size`. Links write the real key (`r=diameter`, `o=-diameter`); old ones still open. Network words gain `key`. Corrected: two electric cases of the A6 freeze applied a link with no `net=` (gas) to electricity's data, a state the app cannot reach; they now carry `net=electric`, and every recorded section, label, group and colour is unchanged. Left for A10: `looking.ts` still maps a `size` row (unreached now, same words).
- 2026-12-20: A6 done. The `diameters` chip is gone: an old `d=` link and the older Agent's `diameter` setting land as a builder row on `size`, editable like any row; links write it as `r=`, old links still open. The chat widget names a fact and its unit from the table, else the rules file ("Lanes at most 2", "Voltage at least 66 kV"); a row's words take the table's label, so a size row reads "Diameter is any of 6 in", not "Size". Freeze (which sections a size keeps, gas and electricity, link and older Agent) unchanged. Found: the property tests' generator still made `diameters`, so it had stopped trying sizes; it makes size rows now. Found for the next step: the table keys its one size column `size` while the Agent says `diameter`, and an oil, refined or water network shows no Diameter at all (its words have no size, the rules file gives it one). Next: one column per quantity, keyed by the rules file, `size` resolved where it arrives.
- 2026-12-20: A5 done. Studio's rows come from the rules file (`statedFacts`, the Agent's `stated_facts`); every quantity gets its number; the edit field's unit comes from the rules file; `keptDiameter` and the client's `diameter*` columns are gone. The freeze (gas, electricity, store's test answers) did not change. Found: store's list on main sends no diameter column (0 of 2,372 rows), so `keptDiameter` already read nothing and KTD2's "equal to store's flag" has nothing to compare until store sends one. Parity is the shared `agent/contract/fact-cases.json`, with three new cases on voltage and lanes, read by both sides. A two-operator mark is a `notice`, not `conflict` (that flag is for sizes).
- 2026-12-20: A4 done: Studio inventory, 16 places; four are owner questions (sufficient data, Details rows, colouring, the tour).
- 2026-12-20: A3 done, with one change of plan: the `diameter` argument is kept until A9, because removing it changes the model's view and needs the eval baseline (KTD8). Found on the way: a rule "voltage is N kV" set Studio's diameter filter.
- 2026-12-20: A1 done. The A0 freeze test had an unused id (deadcode failed on A0); removed, A3 brings it back with its case.

- 2026-12-19, later. Defaults stay and are built as designs (KTD6), so no model step is
  added and nothing may go missing; only the prompt change needs the eval baseline. The
  widget guide goes in `show`'s description. One network always, helpers require it
  (KTD6b).
- 2026-12-19, review. A1 was called a pure refactor: wrong, the lists differ and six
  electric cases change. Studio named in two places: wrong, it is built around one size
  per network. KTD2 said only "no store change": true, and it reverses two decisions of
  12 and 13 December, now said. Widgets through `show` and the prompt moved to part 2
  behind an eval baseline. Labels and the contract's deploy order added.
