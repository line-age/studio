# Universal widgets: the model designs, code fills (plan 2026-12-15-001)

Status: built 2026-12-15 on `feat/agent-in-chat` (U0 to U4, F1, F2; `show` replaced
`count_sections` and the freeze tests retired). Not run: the B56 eval cases (no paid run
without the owner's yes). Open: the two owner questions below.

Branch `feat/agent-in-chat` (line-age/studio#92). Owner, 2026-12-15: "Widgets should be
universal so that any data can be shown inside of them and LLM can use tools and fill
them in however we want." Chosen: the model designs, code fills.

## Today (measured on d8306f6)

- Shell general: `WidgetSpec`, 13 blocks (`src/answer/widgets.py`, Studio's
  `widget-spec.ts`, held equal by the contract test).
- Built only by fixed cases, each with its own title, grouping and columns:
  `counts.count_by` (bars), `count_known` (donut or bars), `count_over_editions` (area),
  `gaps_table`, `sections_table` (tables), `section_card.section_card` (facts, from
  `read_context`), `fact_history.fact_history` (timeline, from the words).
- The model can only name a handle (W1). `count_sections` is the only tool whose job is a
  chart.

## Requirements

- U-R1. One tool, `show`, draws any result of this turn or the whole network as bars,
  donut, area, table, facts or timeline.
- U-R2. Code computes every number, row and value from the data. Unknown stays the word.
  The source line, `sets` and Select are code's.
- U-R3. Grouping by any attribute the network's sections can hold (`attributes_for`,
  so voltage on electric, no gas words), edition, state, pipeline, or how a fact is
  known. Measure: sections, km, mi.
- U-R4. Pipelines are data too: a table of pipelines with their facts, or facts of one.
- U-R5. A combination the data cannot fill goes back to the model with a fixed line
  ("a donut has 2 to 4 parts: that is bars"). Nothing drawn.
- U-R6. The model's title is checked like its prose (`prose.problems`); one that fails
  is replaced by code's title, never shown.
- U-R7. Today's widgets come out byte for byte the same through today's tools (the
  freeze), until the cleanup changes them on purpose.

## Key decisions

- KTD1. Data by handle. Each tool that returns a set of sections or pipelines keeps it in
  `QuestionContext` under a D handle (D1, D2, ...) and names the handle in what the model
  reads. `show(data="network")` is the whole network. Sections are read from the list
  already kept per question (4a), so `pipeline_sections`, `sections_together` and
  `find_nearby` cost no store read to show.
- KTD2. `as` is one or two block kinds: the second block draws the same data again
  (bars and a table of the same groups). WidgetSpec takes up to 3; two is enough and
  keeps the description short.
- KTD3. `group_by` with a table: one row per group (the group, sections, km). Without:
  one row per section or pipeline, `columns` its facts in the model's order.
- KTD4. Caps kept, each from Figma: table up to 4 columns, the first naming the row
  (`122:140`); donut 2 to 4 parts (`118:241`); area up to 3 series. Kept as an open owner
  question, not decided here: bars fold past 7 (Studio folds; the Agent sends every
  group). Lifted: the table of a found set listing 8 rows (now `top`, default 8), the
  area keeping one value (now `top`, up to 3 series with Others and Unknown).
- KTD5. Legend is not offered: it says what the map's colours mean, so it comes only with
  a colouring (Studio's colour widget). Asked for, it goes back with a fixed line.
- KTD6. Timeline takes `group_by` as the fact whose changes are shown, of one section
  read with `read_feature`; the rest of fact_history stays as it is.
- KTD7. The section card stays its own builder (sources per fact, Search for the first
  Unknown); `show(as="facts")` on one section or pipeline is the plain facts block.
- KTD8. count_sections: kept as a thin caller of `show` if the description of `show`
  alone grows more than it saves; removed otherwise. Decided at U4 by the measured
  tool-description tokens and the replayed evals; the report says which.

## Units (one commit each)

- U0. Freeze. `tests/unit/test_widgets_frozen.py`: each of today's widgets through its
  tool on the small world (count_sections by owner, diameter, first_shown, known:owner,
  owner over editions, km and mi; find_sections lacking owner, owner is X, diameter is X;
  read_context's card; a history), checking the whole spec against a recorded JSON beside
  it. No application change.
- U1. "Refactor: ..." One general builder, `src/worked_out/widget_build.py`: groups
  (`by_fact`, `by_edition`, `how_known`, by state, by pipeline), blocks (`bars`, `donut`,
  `area`, `table_of_items`, `table_of_groups`, `facts`), and `widget(...)`. counts.py's
  five builders call it. Frozen tests untouched.
- U2. Data handles (KTD1): `QuestionContext.data`, D handles in find_sections,
  find_pipelines, pipeline_sections, sections_together, find_nearby, read_feature,
  read_context. Tests: each tool names its handle; what it keeps.
- U3. `show` tool, prompt rule, description. Tests: each block kind; each refusal (an
  unknown handle, a fact the network has not, a donut of 9, area without editions, a
  table of 5 columns, facts of many, legend, timeline of a pipeline); a pipeline table;
  the electric network (voltage, invented sections); the title check. Eval cases (about
  20, B56), written, not run.
- U4. Cleanup: the specific cases go where `show` covers them; count_sections decided
  (KTD8); freeze tests retired; tokens counted before and after (free count_tokens).

## What Studio needs (read-store)

- F1. A table row can be picked: a click on a row selects `sets[row[0]]` when the key
  is there (a group, a section, a pipeline), with Undo, as a bar does. Today only
  bars, donut parts and area points select.
- F2. A table of groups has its last cells as numbers ("12", "340 km"): `table-sums.ts`
  should not add a sum row twice when the Agent sends a total row. Check only.
- F3. Nothing else: no new block, no new field. The contract test stays green.

## Verification

- `agent/scripts/check` after each unit; known stale-eval failure only.
- Coverage of the changed files, lines and branches.
- No live run; B56 cases recorded only on the owner's yes, with the cost.

## Open questions (owner)

- Bars past 7: fold in Studio (today), or send `top` and an Others bar from the Agent?
- Table up to 4 columns: keep (Figma `122:140`), or widen?
