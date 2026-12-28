# Fixture data

There is no API yet. The app reads one JSON file that describes a network:
its editions, pipelines, sections, what is known about each section and where
that is cited. This page is the format. `src/data/schema.ts` is the same thing
as code and is what the app checks a file against.

## Use your own file

1. Put the file in `public/fixtures/local/`, for example
   `public/fixtures/local/network.json`. That directory is ignored by git, so
   real names never reach the repository.
2. In `.env.local` set `VITE_FIXTURE_URL=/fixtures/local/network.json`.
3. Restart `pnpm dev`.

No code changes. If the file does not match the format, the app says which
field is wrong instead of starting.

Without `VITE_FIXTURE_URL` the app reads the sample: two small invented networks, a
file each. `public/fixtures/sample.json` is natural gas and opens first;
`public/fixtures/sample-electric.json` is electricity, picked in the top bar (or
`?net=electric` in the address). Rebuild both, and the natural gas
sample's map scan, with `pnpm fixtures:sample`. Only
invented data is committed. A file of your own is one network: the top bar names it
and offers no other.

## Shape

```jsonc
{
  "version": 2, // a version 1 file still loads
  "name": "Calder Valley network",
  // optional: which of store's networks this is ("gas", "electric", "oil", "refined",
  // "road", "water"). Natural gas when left out. It sets the words on screen (a gas
  // network has pipelines, an electricity network lines) and which fact says a
  // section's size (Diameter, Voltage): src/data/network-words.ts.
  "network": "gas",
  "editions": [
    // the map editions, any order
    { "id": "ed-1937", "year": 1937, "label": "1937 edition" },
  ],

  "pipelines": [
    // list order is display order
    {
      "id": "p-012",
      "code": "P-012",
      "name": "Calder Valley", // or null: no source names it; it goes by its code
      "claims": [
        // optional: name, owner, operator; one claim per period
        {
          "attribute": "Owner",
          "value": "Calder Valley Gas Co.",
          "valid": "../1936",
          "citations": [
            {
              "source": "Plains Gas Review, 1936",
              "role": "states",
              "locator": "p. 214",
            },
          ],
        },
      ],
    },
  ],

  "sections": [
    {
      "id": "s-0142",
      "code": "S-0142",
      "name": "Harlow to Brecken", // or null: it goes by its code
      "pipelineId": "p-012", // confirmed only; null: in no pipeline
      "proposedMemberships": [
        // optional: a pipeline a tool proposes and nobody has confirmed
        // { "id": "pm-001", "pipelineId": "p-031", "score": 0.92, "proposer": "stitch" }
      ],
      "editionIds": ["ed-1937"], // the editions that show it
      "geometry": {
        // GeoJSON, longitude then latitude
        "type": "LineString", // or "MultiLineString"
        "coordinates": [
          [-97.4, 36.28],
          [-97.05, 36.52],
        ],
      },
      "claims": [
        {
          "attribute": "Diameter",
          "value": null, // null is Unknown
          "citations": [],
          "proposals": [
            // what the AI proposes; never applied
            {
              "value": "12 in",
              "citation": {
                "source": "1937 edition",
                "locator": "grid ref. F-7",
                "quote": "\"12 IN.\"",
              },
            },
          ],
        },
        {
          "id": "c-0142-first-seen", // optional
          "attribute": "First seen",
          "value": "1937 edition",
          "valid": "../1937", // optional: the period, as the source gave it
          "citations": [
            {
              "source": "Trunk gas lines map, 1937",
              "role": "map_shows", // optional: what the source does for the claim
              "asOf": "1937", // optional: the date a map is as of
              "identifier": "invented-scan-1937.tif", // optional: the map's scan
              "locator": "grid ref. F-7",
              "file": "traces/1937/base.gpkg", // optional: the trace file
            },
          ],
        },
      ],
      "proposedEnds": [
        // optional: an end or a cut a tool proposes; never applied
        {
          "id": "pe-001",
          "kind": "end", // or "cut"
          "otherSectionId": "gone-001", // the line traced as gone
          "score": 0.99,
          "proposer": "stitch", // optional: a tool, never a person
          "geometry": { "type": "LineString", "coordinates": [] },
          "citations": [], // the map that shows it, the map that does not
        },
      ],
      "changedSinceReview": false, // optional
    },
  ],

  "proposedPaths": [
    // optional: dashed lines on the map
    {
      "id": "pp-001",
      "sectionId": "s-0142",
      "editionIds": ["ed-1937"],
      "geometry": { "type": "LineString", "coordinates": [] },
    },
  ],

  "notes": [
    // optional: numbered pins
    {
      "id": "n-001",
      "number": 1,
      "sectionId": "s-0142",
      "position": [-97.2, 36.4],
      "text": "The 1937 edition letters the diameter along this section.",
      "quote": "\"12 IN.\"",
      "source": "1937 edition, grid ref. F-7",
    },
  ],

  "agentThread": [
    // optional: one static conversation
    {
      "kind": "user",
      "text": "What is known about this?",
      "attachment": { "sectionId": "s-0142" },
    },
    {
      "kind": "assistant",
      "text": "Store holds these claims about Harlow to Brecken.",
      "statements": [
        // version 2: each statement with what it rests on
        {
          "text": "It is first seen on the 1937 edition.",
          "refs": [
            {
              "kind": "claim",
              "owner": "section",
              "ownerId": "s-0142",
              "attribute": "First seen",
            },
          ],
        },
        { "text": "Store does not say when it was built." }, // no refs: store has nothing
      ],
    },
  ],
}
```

## Rules the app enforces

- A claim with a value needs at least one citation. Without a source the value
  is `null`, which the screen shows as Unknown. Never an empty string, a dash
  or a guess.
- An Unknown claim cannot carry citations. A proposal is how a candidate value
  and its source are recorded before a person decides.
- Ids are unique within their list. `pipelineId`, `editionIds` and `sectionId`
  must point at something that exists.
- Coordinates are WGS 84 degrees, longitude first, as in GeoJSON.
- Counts (sections per pipeline, claims cited, Unknown) are never stored. The
  app derives them, so they cannot disagree with the data.
- A section's `tracedBy` (`id`, `name`) says who traced its line. In a committed
  fixture the people are invented; a real tracer's name never goes in one.
- A section's `values` (each claim row's value and how many proposals wait) are
  worked out from its `claims` when the file is read. Do not write them in a
  fixture; store's data has them in place of the claims, which it reads per section.

## Evidence (version 2)

Everything here is optional, so a version 1 file still loads.

- A citation's `role` says what the source does for the claim: `map_shows`,
  `map_omits`, `states` or `confirms`. The screen says "Shown on", "Not on", "States",
  "Confirms".
- `asOf` is the date a map's content is as of, written as the source gives it:
  `"1953"`, `"1929-08"`. The screen shows "1953 edition, as of 31 December 1953". It is
  never a build date.
- `identifier` is the source's own, as store records it: for a map, its scan. Studio finds
  the scan's tiles by it, in `public/fixtures/scans/index.json`. The sample has a scan
  for its 1937 map only, and its line from Hask to Sorrel is printed away from its trace
  on purpose.
- `locator` is a place in the source (a page, a grid reference). The trace file a map
  reading was drawn in is not a place in the source; it goes in `file` and is shown
  last.
- A claim's `valid` is the period it holds for, as the source gave it: `"../1929-08"`
  (by August 1929), `"1929-08/1931"` (between August 1929 and 1931), `"1931/.."`
  (from 1931). The screen never shows it as a bare year.
- `id` on a claim, a citation or a proposal is the record's id where the data has one.
- `proposedEnds` on a section: a later map no longer shows all of it (`"end"`) or part
  of it (`"cut"`). The line traced as gone is not a section: it is in no list and no
  count, and is only its `geometry` and `citations` here. An end shows as a proposal on
  the section's `Last seen` claim and a cut on its `Geometry` claim, so the section
  needs those claims for the proposal to be seen. Last seen stays Unknown while an end
  is only proposed.
- `links` on a section, optional: its links to other sections, read only, under its
  facts. Each has an `id`, a `relation` (`"same_as"`, `"overlaps"`, `"cut_from"`,
  `"cut_into"`), the `otherSectionId` and a `status` (`"confirmed"` or `"proposed"`).
  The sample has none.

## Words

The types and the interface use the project glossary: **section**, **claim**,
**citation**. A removal (a line a later map no longer shows) is called "a line traced
as gone" on the screen. "Pipeline" (a named group of sections), "edition", "proposal" and
"Unknown" are Studio's words and are not in the glossary yet.

## Pipelines (version 2)

A pipeline's name, owner and operator are claims on the pipeline (`pipelines[].claims`),
each with its period, never on its sections. An owner that changed is two claims. A
section's `pipelineId` is the pipeline a person confirmed it part of; a proposal is in
`proposedMemberships` and changes nothing. A pipeline with no confirmed section, only
proposed ones, is a proposed pipeline. A section with no pipeline is in the Sections
list only. A section's own `Owner`, `Operator` or `Name` claim is read: its row shows
it, marked when it is not its pipeline's. A section with none reads its pipeline's,
worked out when the file is read; a file never writes it twice.

## Attributes the filters read

Attribute names are free text, but two of them drive filters:

- `Owner`, on a pipeline or a section: the company. Its values are the choices under
  "Company"; a section has the companies of its pipeline and its own, and search finds
  the pipeline by them.
- `Status`: Build date has no claim of its own. It is worked out from a section's
  `Status` claim when the file is read: `"operational"` with `"valid": "1934"`, cited
  to a text, reads "In service by 1934"; `"under_construction"` in one year and
  `"operational"` from a later one read "1939 to 1940". A status cited only to maps
  never fills it. A `Build date` claim in a file is not read. The "Build date" range
  reads the years that row covers: "In service by 1940" is 1940 or earlier.

A section where Owner or Build date is Unknown (`"value": null`) is left out when that
filter is set: Unknown is not a company and is in no range. The names are constants in
`src/data/derive.ts` (`COMPANY_ATTRIBUTE`, `BUILD_DATE_ATTRIBUTE`).

## When a record was added

A section may carry `"addedAt": "2026-11-12"`: the day its record was added to Lineage
(traced or imported), as an ISO day with no time. It is optional. The "Added to Lineage"
filter is a from-to range of days over it; a section without `addedAt` is left out
while that filter is set. This is not the build date and not the edition a line first
appears in; those are claims with sources.

## History

`history` is optional: the changes the right panel's History tab lists, invented in the
sample. Each has an `id`, `at` (an ISO time with its zone), `who` (`kind` `person` with
a `name`, or `agent`), a `verb` (`set`, `proposed`, `added`, `removed`), the `thing`
changed (`kind` `section` or `pipeline` and its `id`), and, as they apply, the `fact`,
the `value` and `to` (the pipeline a section was added to or removed from). A
pipeline's History holds its sections' changes too. What a person changes in a visit is
added to it until the page is read again. Store serves no history yet.

## No pipelines yet

Data that has only sections leaves `pipelines` empty and every `pipelineId` null. Studio
then opens grouped by edition, the sections under the edition that is the first to
show them; grouped by pipeline they are one row, "No pipeline". This is how data read from the
Lineage store looks today; see "Real data from store" in the repo `README.md`.
