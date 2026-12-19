import { z } from "zod"

/*
 * What a tool sends for a widget (Figma "One shell, nine blocks", `115:1700`).
 * The Agent fills this; Studio draws it. It never carries layout, colours or
 * markup, so a widget cannot look wrong whatever the model writes. The Agent's
 * own schema mirrors it (agent/src/answer/widgets.py), and sends null for a
 * field it leaves out, so every optional field is nullish.
 */

/** The Agent's tools, by the key Studio words them with (`widgets/tool-words.ts`). */
export const toolKey = z.enum([
  "filter",
  "style",
  "column",
  "store",
  "count",
  "places",
  "journals",
  "web",
  "history",
  "help",
  "map",
])
export type ToolKey = z.infer<typeof toolKey>

/** A value; null is Unknown, said as the word, never a blank. */
const value = z.string().nullable()

/** A series' colour: one of the chart colours, or Unknown's, or a quiet grey. */
export const seriesColour = z.enum([
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "unknown",
  "muted",
])
export type SeriesColour = z.infer<typeof seriesColour>

/**
 * A line's colour on the map: a series colour, a set's state colour, or one
 * of the map's six line colours a group by a fact takes (Figma `121:105`).
 */
export const lineColour = z.enum([
  ...seriesColour.options,
  "red",
  "green",
  "orange",
  "purple",
  "yellow",
  "pine",
  "slate",
  "brown",
  "rose",
  "moss",
  "navy",
])
export type LineColour = z.infer<typeof lineColour>

/** A condition of a filter: the fact or place, how it compares, the value. */
const condition = z.object({
  fact: z.string().min(1),
  comparison: z.string().min(1),
  value,
})

const conditionsBlock = z.object({
  kind: z.literal("conditions"),
  conditions: z.array(condition),
  /** How many pass, of how many: drawn as a share bar. */
  shown: z.number().int().nonnegative(),
  of: z.number().int().positive(),
  /** One muted line under the bar: "412 km as drawn". */
  note: z.string().nullish(),
  /** The Unknown switch: whether a section whose value is Unknown passes. Not decided. */
  unknown: z.enum(["kept", "left out"]).nullish(),
})

const factsBlock = z.object({
  kind: z.literal("facts"),
  rows: z.array(
    z.object({
      label: z.string().min(1),
      value,
      /** How many sources, muted after the value: "2 sources". */
      note: z.string().nullish(),
    })
  ),
  /** How many of the facts are cited, only proposed, and Unknown (Figma `122:140`). */
  summary: z
    .object({
      cited: z.number().int().nonnegative(),
      proposed: z.number().int().nonnegative(),
      unknown: z.number().int().nonnegative(),
    })
    .nullish(),
})

const tableBlock = z.object({
  kind: z.literal("table"),
  /** Up to four; the first names the row. */
  columns: z.array(z.string().min(1)).min(1).max(4),
  rows: z.array(z.array(value)),
  /** How many rows there are in all, when more than are sent. */
  total: z.number().int().positive().nullish(),
})

const ticksBlock = z.object({
  kind: z.literal("ticks"),
  items: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      /** What it is: "town", "county", "river". */
      kind: z.string(),
      /** Where it is against the line: "west end", "12 km of 38". */
      note: z.string().nullish(),
      ticked: z.boolean(),
    })
  ),
})

const timelineBlock = z.object({
  kind: z.literal("timeline"),
  entries: z.array(
    z.object({
      who: z.string().min(1),
      did: z.enum(["accepted", "proposed", "rejected", "set", "replaced"]),
      what: z.string().min(1),
      when: z.string().min(1),
      /** When it was made (ISO 8601): said in the reader's day and time ("Today 14:20"), else `when`. */
      at: z.string().nullish(),
    })
  ),
  /** What holds now, under the entries. */
  holds: z.object({ value, cited: z.boolean() }).nullish(),
})

const stepsBlock = z.object({
  kind: z.literal("steps"),
  steps: z.array(z.string().min(1)).min(1),
})

const legendBlock = z.object({
  kind: z.literal("legend"),
  items: z.array(
    z.object({
      label: z.string().min(1),
      count: z.number().int().nonnegative(),
      colour: lineColour,
    })
  ),
})

const quotesBlock = z.object({
  kind: z.literal("quotes"),
  /** The words searched for, each a chip. */
  terms: z.array(z.string().min(1)),
  /** Where and when it searched: "In 3 journals, 1929 to 1931". */
  scope: z.string(),
  /** How many of how many are shown: "3 of 81, best match first". */
  shown: z.string(),
  passages: z.array(
    z.object({
      source: z.string().min(1),
      date: z.string(),
      page: z.string(),
      words: z.string().min(1),
      /** The part of the words that matched, drawn in bold. */
      match: z.string().nullish(),
    })
  ),
})

const contextBlock = z.object({
  kind: z.literal("context"),
  things: z.array(
    z.object({
      id: z.string().min(1),
      kind: z.enum(["selection", "view", "editions"]),
      label: z.string().min(1),
      value: z.string().min(1),
      note: z.string().nullish(),
    })
  ),
})

const setColourBlock = z.object({
  kind: z.literal("set-colour"),
  /** The set, in the rule's words. */
  set: z.string().min(1),
  colour: lineColour,
  /** Every other line drawn faint while the set has its colour. */
  fade: z.boolean(),
  note: z.string().nullish(),
})

const barsBlock = z.object({
  kind: z.literal("bars"),
  /** Lying down (a label, a bar, a number per row) or upright (a column per group). */
  direction: z.enum(["across", "up"]),
  unit: z.string(),
  /** What the groups are, as the table's first column says it: "Owner", "Voltage". */
  group: z.string().min(1).nullish(),
  /** One per group; a null label is the Unknown group, always drawn last. */
  rows: z.array(
    z.object({
      label: z.string().min(1).nullable(),
      value: z.number().nonnegative(),
    })
  ),
})

const areaBlock = z.object({
  kind: z.literal("area"),
  unit: z.string(),
  /**
   * What one point is, in the network's words, said after its `at`: "1950
   * edition", "1930s decade". Absent, "edition".
   */
  point: z.string().min(1).nullish(),
  /** The parts stacked, each with its colour. */
  series: z
    .array(
      z.object({
        key: z.string().min(1),
        label: z.string().min(1),
        colour: seriesColour,
      })
    )
    .min(1)
    .max(3),
  /** One point per year or edition: its label and a value per series key. */
  points: z.array(
    z.object({
      at: z.string().min(1),
      values: z.record(z.string(), z.number().nonnegative()),
    })
  ),
})

const donutBlock = z.object({
  kind: z.literal("donut"),
  /** The whole, said in the middle: "2,324 sections". */
  total: z.string().min(1),
  /** What the parts count, as the table's column says it: "Lines"; else "Sections". */
  unit: z.string().min(1).nullish(),
  /** What the parts are, as the table's first column says it: "Owner"; else "Part". */
  group: z.string().min(1).nullish(),
  parts: z
    .array(
      z.object({
        label: z.string().min(1),
        value: z.number().nonnegative(),
        state: z.enum(["cited", "proposed", "unknown", "other"]),
      })
    )
    /** Two to four parts that add up; more is a bar chart (Figma `118:241`). */
    .min(2)
    .max(4),
})

export const widgetBlock = z.discriminatedUnion("kind", [
  conditionsBlock,
  factsBlock,
  tableBlock,
  ticksBlock,
  timelineBlock,
  stepsBlock,
  legendBlock,
  quotesBlock,
  contextBlock,
  setColourBlock,
  barsBlock,
  areaBlock,
  donutBlock,
])
export type WidgetBlock = z.infer<typeof widgetBlock>
export type BlockKind = WidgetBlock["kind"]
export type BlockOf<K extends BlockKind> = Extract<WidgetBlock, { kind: K }>

/** What the head says on the right: a count or word, or a switch of two or three. */
const widgetMeta = z.union([
  z.object({ kind: z.literal("count"), text: z.string().min(1) }),
  z.object({
    kind: z.literal("switch"),
    options: z.array(z.string().min(1)).min(2).max(3),
    chosen: z.string().min(1),
  }),
])
export type WidgetMeta = z.infer<typeof widgetMeta>

const widgetAction = z.object({
  id: z.string().min(1),
  /** The verb and its object: "Select 214", "Show all 612". */
  label: z.string().min(1),
  /**
   * The next step this press asks the Agent for, by the id the thread keeps it
   * under (a search card); none for a press Studio makes itself.
   */
  offer: z.string().nullish(),
})

export const widgetSpec = z.object({
  id: z.string().min(1),
  tool: toolKey,
  title: z.string().min(1),
  meta: widgetMeta.nullish(),
  blocks: z.array(widgetBlock).min(1).max(3),
  /** Where it read from: "From store · 1955 edition". Always said. */
  source: z.string().min(1),
  /** It changed what the person sees, so Undo puts it back. */
  undo: z.boolean(),
  /** At most two; the last is the next step. */
  actions: z.array(widgetAction).max(2),
  /**
   * The sections behind what can be selected: a group by its label as the
   * chart reads it ("Unknown" for the Unknown group), a point over editions
   * by its `at`, or an action by its id.
   * Studio selects the ones the screen shows, as a click would.
   */
  sets: z.record(z.string(), z.array(z.string())).nullish(),
})
export type WidgetSpec = z.infer<typeof widgetSpec>
