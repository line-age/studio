import type { WidgetSpec } from "@/data/agent/widget-spec"

/*
 * Widgets as the redesign file draws them (`121:101`, `118:3`), for stories
 * and tests. Every name, place and number is invented.
 */

export const FILTER: WidgetSpec = {
  id: "w-filter",
  tool: "filter",
  title: "Filter",
  meta: { kind: "count", text: "23 of 2,324" },
  blocks: [
    {
      kind: "conditions",
      conditions: [
        { fact: "Place", comparison: "within 10 km of", value: "Tulsa" },
        { fact: "Place", comparison: "crosses", value: "Arkansas River" },
        { fact: "Owner", comparison: "is", value: null },
      ],
      shown: 23,
      of: 2324,
      note: "412 km as drawn",
    },
  ],
  source: "From store · places from outside data",
  undo: true,
  actions: [{ id: "select", label: "Select 23" }],
}

export const COLOUR_BY: WidgetSpec = {
  id: "w-colour-by",
  tool: "style",
  title: "Colour by",
  meta: {
    kind: "switch",
    options: ["Owner", "Diameter", "First seen"],
    chosen: "Owner",
  },
  blocks: [
    {
      kind: "legend",
      items: [
        { label: "Harlow Gas", count: 612, colour: "pine" },
        { label: "Kansas Natural", count: 388, colour: "slate" },
        { label: "Lone Star", count: 301, colour: "brown" },
        { label: "Panhandle", count: 274, colour: "rose" },
        { label: "Cities Service", count: 197, colour: "moss" },
        { label: "11 more owners", count: 140, colour: "navy" },
        { label: "Unknown", count: 412, colour: "unknown" },
      ],
    },
  ],
  source: "Your view only · the map key shows the same",
  undo: true,
  actions: [{ id: "reset", label: "Reset" }],
}

export const COLOUR_A_SET: WidgetSpec = {
  id: "w-colour-set",
  tool: "style",
  title: "Colour a set",
  meta: { kind: "count", text: "23 sections" },
  blocks: [
    {
      kind: "set-colour",
      set: "Near Tulsa, no owner",
      colour: "rose",
      fade: true,
      note: "The rest of the network is drawn faint, in grey.",
    },
  ],
  source: "Your view only",
  undo: true,
  actions: [{ id: "select", label: "Select 23" }],
}

export const SECTION_FACTS: WidgetSpec = {
  id: "w-section",
  tool: "store",
  title: "Pell Creek to Orrin",
  meta: { kind: "count", text: "GS-0413" },
  blocks: [
    {
      kind: "facts",
      rows: [
        { label: "Pipeline", value: "Harlow to Dunmere trunk" },
        { label: "Owner", value: "Harlow Gas Company", note: "2 sources" },
        { label: "Diameter", value: "16 in", note: "1 source" },
        { label: "First seen", value: "1947 edition", note: "1 map" },
        { label: "Last seen", value: null },
        { label: "Built", value: null },
        { label: "Length", value: "38 km", note: "worked out" },
      ],
      summary: { cited: 3, proposed: 1, unknown: 2 },
    },
  ],
  source: "From store · 4 claims, 3 sources",
  undo: false,
  actions: [
    { id: "map", label: "Show on map" },
    { id: "search", label: "Search for Built", offer: "way-built" },
  ],
  // The test network's sections, so a story in Studio can move the map.
  sets: { map: ["s-1"], search: ["s-1"] },
}

export const OWNED_BY: WidgetSpec = {
  id: "w-owned-by",
  tool: "store",
  title: "Owned by Harlow Gas",
  meta: { kind: "count", text: "5 of 612" },
  blocks: [
    {
      kind: "table",
      columns: ["Section", "Diameter", "Length"],
      rows: [
        ["Pell Creek to Orrin", "16 in", "38 km"],
        ["Orrin to Dunmere", "16 in", "126 km"],
        ["Harlow yard spur", null, "4 km"],
        ["Wexby to Castell", "20 in", "212 km"],
        ["Castell loop", null, "61 km"],
      ],
      total: 612,
    },
  ],
  source: "From store · owner on the pipeline",
  undo: false,
  actions: [
    { id: "select", label: "Select 612" },
    { id: "all", label: "Show all 612" },
  ],
  // In a story the test network stands for the 612 found.
  sets: { select: ["s-1", "s-2", "s-3"], all: ["s-1", "s-2", "s-3"] },
}

export const FACT_HISTORY: WidgetSpec = {
  id: "w-history",
  tool: "history",
  title: "Owner of Pell Creek to Orrin",
  meta: { kind: "count", text: "3 changes" },
  blocks: [
    {
      kind: "timeline",
      entries: [
        {
          who: "You",
          did: "accepted",
          what: "Harlow Gas Company · 2 sources",
          when: "Today 14:20",
        },
        {
          who: "The Agent",
          did: "proposed",
          what: "Harlow Gas Company · found by cite",
          when: "Yesterday 16:05",
        },
        {
          who: "Sample Person",
          did: "rejected",
          what: "Kansas Natural Gas · source did not name the line",
          when: "Yesterday 09:12",
        },
      ],
      holds: { value: "Harlow Gas Company", cited: true },
    },
  ],
  source: "From the claims and their sources",
  undo: false,
  actions: [{ id: "history", label: "Show in History" }],
  sets: { history: ["s-1"] },
}

export const CONTEXT: WidgetSpec = {
  id: "w-context",
  tool: "map",
  title: "Context for this chat",
  meta: { kind: "count", text: "3 things" },
  blocks: [
    {
      kind: "context",
      things: [
        {
          id: "selection",
          kind: "selection",
          label: "Selection",
          value: "23 sections",
          note: "by Lasso, in 2 pipelines",
        },
        {
          id: "view",
          kind: "view",
          label: "Map view",
          value: "Around Tulsa",
          note: "about 80 km across",
        },
        {
          id: "editions",
          kind: "editions",
          label: "Editions shown",
          value: "1947 to 1955",
          note: "3 editions",
        },
      ],
    },
  ],
  source: "Sent with your next question",
  undo: false,
  actions: [{ id: "clear", label: "Clear" }],
}

export const PLACES: WidgetSpec = {
  id: "w-places",
  tool: "places",
  title: "Places along the line",
  meta: { kind: "count", text: "4 of 6" },
  blocks: [
    {
      kind: "ticks",
      items: [
        {
          id: "p1",
          label: "Pell Creek",
          kind: "town",
          note: "west end",
          ticked: true,
        },
        {
          id: "p2",
          label: "Orrin",
          kind: "town",
          note: "east end",
          ticked: true,
        },
        {
          id: "p3",
          label: "Harlow",
          kind: "town",
          note: "1 km away",
          ticked: true,
        },
        {
          id: "p4",
          label: "Cedar County",
          kind: "county",
          note: "12 km of 38",
          ticked: false,
        },
        {
          id: "p5",
          label: "Kansas",
          kind: "state",
          note: "whole line",
          ticked: true,
        },
        {
          id: "p6",
          label: "Little Blue River",
          kind: "river",
          note: "crossed",
          ticked: false,
        },
      ],
    },
  ],
  source: "Outside data · names of today",
  undo: false,
  actions: [
    { id: "show", label: "Show on map" },
    { id: "use", label: "Use in search" },
  ],
}

export const JOURNALS: WidgetSpec = {
  id: "w-journals",
  tool: "journals",
  title: "Journals: Pell Creek",
  meta: { kind: "count", text: "81 passages" },
  blocks: [
    {
      kind: "quotes",
      terms: ["Pell Creek", "gas line"],
      scope: "In 3 journals, 1929 to 1931",
      shown: "3 of 81, best match first",
      passages: [
        {
          source: "Trade journal",
          date: "12 June 1930",
          page: "p. 41",
          words:
            "...the line from Pell Creek to Orrin will be laid by the Harlow Gas Company this summer...",
          match: "Harlow Gas Company",
        },
        {
          source: "Trade journal",
          date: "3 March 1931",
          page: "p. 18",
          words: "...sixteen-inch pipe reached Pell Creek in February...",
          match: "sixteen-inch",
        },
        {
          source: "Pipeline journal",
          date: "November 1929",
          page: "p. 7",
          words: "...a survey party left Pell Creek for the east...",
        },
      ],
    },
  ],
  source: "From corpus · free",
  undo: false,
  actions: [
    { id: "narrow", label: "Narrow" },
    { id: "all", label: "Show all 81" },
  ],
}

export const HELP_STEPS: WidgetSpec = {
  id: "w-help",
  tool: "help",
  title: "Pipelines",
  blocks: [
    {
      kind: "steps",
      steps: [
        "Select the sections that make one line.",
        "Open Details and choose Make pipeline.",
        "Give it a name, or leave it Unknown.",
      ],
    },
  ],
  source: "From Help",
  undo: false,
  actions: [{ id: "open", label: "Open Help" }],
}

/** Twelve rows, so the table ends in "Show all". */
export const LONG_TABLE: WidgetSpec = {
  ...OWNED_BY,
  id: "w-long",
  meta: { kind: "count", text: "12 sections" },
  blocks: [
    {
      kind: "table",
      columns: ["Section", "Length"],
      rows: Array.from({ length: 12 }, (_, i) => [
        `Sample section ${i + 1}`,
        `${200 - i * 12} km`,
      ]),
    },
  ],
  actions: [{ id: "select", label: "Select 12" }],
}

const CHART_TABLE: WidgetSpec["meta"] = {
  kind: "switch",
  options: ["Chart", "Table"],
  chosen: "Chart",
}

export const PER_DIAMETER: WidgetSpec = {
  id: "w-per-diameter",
  tool: "count",
  title: "Sections per diameter",
  meta: CHART_TABLE,
  blocks: [
    {
      kind: "bars",
      direction: "up",
      unit: "Sections",
      rows: [
        { label: "6 in", value: 67 },
        { label: "8 in", value: 290 },
        { label: "12 in", value: 404 },
        { label: "16 in", value: 612 },
        { label: "20 in", value: 331 },
        { label: "24 in", value: 208 },
        { label: null, value: 412 },
      ],
    },
  ],
  source: "From store · every section",
  undo: false,
  actions: [{ id: "select", label: "Select 612" }],
}

export const PER_STATE: WidgetSpec = {
  id: "w-per-state",
  tool: "count",
  title: "Km of line per state",
  meta: CHART_TABLE,
  blocks: [
    {
      kind: "bars",
      direction: "across",
      unit: "km",
      rows: [
        { label: "Texas", value: 4120 },
        { label: "Oklahoma", value: 1980 },
        { label: "Kansas", value: 1510 },
        { label: "Louisiana", value: 1170 },
        { label: "Arkansas", value: 420 },
        { label: "Missouri", value: 260 },
        { label: "Nebraska", value: 180 },
        { label: null, value: 220 },
      ],
    },
  ],
  source: "From store · 1955 edition · km as drawn",
  undo: false,
  actions: [{ id: "select", label: "Select 214" }],
}

export const BY_EDITION: WidgetSpec = {
  id: "w-by-edition",
  tool: "count",
  title: "Km of line by edition",
  meta: CHART_TABLE,
  blocks: [
    {
      kind: "area",
      unit: "km",
      series: [
        { key: "known", label: "Owner known", colour: "chart-1" },
        { key: "unknown", label: "Owner Unknown", colour: "unknown" },
      ],
      points: [
        { at: "1929", values: { known: 2100, unknown: 900 } },
        { at: "1937", values: { known: 3900, unknown: 1200 } },
        { at: "1950", values: { known: 6900, unknown: 1500 } },
        { at: "1955", values: { known: 8200, unknown: 1400 } },
        { at: "1963", values: { known: 9600, unknown: 1300 } },
      ],
    },
  ],
  source: "From store · 5 editions · km as drawn",
  undo: false,
  actions: [{ id: "open", label: "Open 1950" }],
}

export const HOW_MUCH_KNOWN: WidgetSpec = {
  id: "w-known",
  tool: "count",
  title: "Owner: how much is known",
  meta: CHART_TABLE,
  blocks: [
    {
      kind: "donut",
      total: "2,324 sections",
      parts: [
        { label: "Cited", value: 1640, state: "cited" },
        { label: "Proposed", value: 272, state: "proposed" },
        { label: "Unknown", value: 412, state: "unknown" },
      ],
    },
  ],
  source: "From store, every section",
  undo: false,
  actions: [
    { id: "search", label: "Search one" },
    { id: "select", label: "Select 412" },
  ],
}

/** Data activity over a span: claims a day, then who made them. */
export const CHANGES: WidgetSpec = {
  id: "w-changes",
  tool: "history",
  title: "Changes",
  meta: { kind: "switch", options: ["Today", "Week", "Month"], chosen: "Week" },
  blocks: [
    {
      kind: "bars",
      direction: "up",
      unit: "Claims",
      rows: [
        { label: "Mon", value: 12 },
        { label: "Tue", value: 31 },
        { label: "Wed", value: 8 },
        { label: "Thu", value: 44 },
        { label: "Fri", value: 19 },
      ],
    },
    {
      kind: "bars",
      direction: "across",
      unit: "Claims",
      rows: [
        { label: "You", value: 52 },
        { label: "The Agent", value: 38 },
        { label: "Sample Person", value: 24 },
      ],
    },
  ],
  source: "From the claims · edits that are not claims do not show",
  undo: false,
  actions: [{ id: "history", label: "Show in History" }],
}

/** A tool's numbers no board was drawn for: twelve groups, one Unknown. */
export const UNDESIGNED: WidgetSpec = {
  id: "w-undesigned",
  tool: "count",
  title: "Sections per first-seen edition",
  meta: CHART_TABLE,
  blocks: [
    {
      kind: "bars",
      direction: "across",
      unit: "Sections",
      rows: [
        ...[
          1929, 1931, 1937, 1947, 1950, 1953, 1955, 1957, 1963, 1965, 1968,
        ].map((year, i) => ({
          label: `${year}`,
          value: 40 + ((i * 37) % 180),
        })),
        { label: null, value: 12 },
      ],
    },
  ],
  source: "From store · every section",
  undo: false,
  actions: [],
}
