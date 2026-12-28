import { z } from "zod"
import { SIZE_FACTS } from "@/data/network-words"
import { toolKey, widgetSpec } from "./widget-spec"
import { findingFact } from "./finding-facts"

/*
 * The answer the Agent service gives (studio/agent/contract/answer.schema.json).
 * Only an answer the service checked against store is shown.
 */

/**
 * A set's colour on the map, as the person asked for it (the owner,
 * 2026-12-14). Never chart-1, the selection's blue.
 */
export const mapColour = z.enum([
  "red",
  "green",
  "orange",
  "purple",
  "yellow",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
])
export type MapColour = z.infer<typeof mapColour>

export const agentAnswerRef = z.object({
  type: z.enum([
    "claim",
    "citation",
    "link",
    "feature",
    "source",
    "help",
    "set",
  ]),
  id: z.string().min(1),
  feature_id: z.string().nullable().optional(),
  attribute: z.string().nullable().optional(),
  status: z
    .enum(["accepted", "candidate", "rejected", "proposed", "confirmed"])
    .nullable()
    .optional(),
  asserter: z.enum(["person", "pipeline"]).nullable().optional(),
  /** What it opens, named by the service from what it read. */
  label: z.string().nullable().optional(),
  /** For a claim: its source and page, shown beside the statement; null when none. */
  source: z.string().nullable().optional(),
  /** For a claim: the quoted passage and a link to the source, shown on hover. */
  quote: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
  /** For a claim: what its source does for it, and a map's as-of date (EDTF). */
  role: z.string().nullable().optional(),
  as_of: z.string().nullable().optional(),
})

/**
 * One thing the Agent did for an answer, in plain words (its chain of thought).
 * `by: "cite"` marks a line from a search of our sources.
 */
export const agentStep = z.object({
  text: z.string(),
  done: z.boolean(),
  by: z.string().nullable().optional(),
  /** The tool this step ran, when the Agent names it: its words and icon are Studio's. */
  tool: toolKey.nullable().optional(),
  /**
   * What the step is, for the working line (Figma `127:248`): `thinking` before
   * a tool is chosen, `tool` a tool running, `reading` what it gave. The last
   * two are sent only while the Agent works (agent/src/agent/progress.py).
   */
  phase: z.enum(["thinking", "tool", "reading"]).nullable().optional(),
  /** One of a plan: more than one tool asked for at once. */
  plan: z.boolean().optional(),
  /** Planned and not started yet. */
  waiting: z.boolean().optional(),
  /** Ended without its result. */
  failed: z.boolean().optional(),
  /** Ended, and every set it found was empty. */
  nothing: z.boolean().optional(),
})
export type AgentStep = z.infer<typeof agentStep>

/** The fixed rules a lead is found by (studio/agent/src/answer/schemas.py, LeadRule). */
const leadRule = z.enum([
  "neighbour_source",
  "neighbour_owner",
  "pipeline_claims",
  "edition_window",
  "proposed_link",
  "rejected_value",
  "conflict",
  "pipeline_candidate",
])

/**
 * A page of our journals a search listed (studio/agent/src/answer/schemas.py,
 * JournalPage). It mentions the name or a town: never evidence by itself.
 */
const journalPage = z.object({
  title: z.string(),
  /** The page number printed on it, when known. */
  page: z.string().nullable().optional(),
  url: z.string(),
  /** Its words, the best first; `spans` is where the matches stand, [from, to). */
  snippets: z
    .array(
      z.object({
        text: z.string(),
        spans: z.array(z.tuple([z.number(), z.number()])).default([]),
      })
    )
    .default([]),
  /** The search opened and read it. */
  opened: z.boolean().default(false),
})
export type JournalPage = z.infer<typeof journalPage>

/**
 * One question put to our journals in a search: a passage holds one phrase of
 * every group of `together` and none of `without`. Code asks first, strictest
 * first (`step` says which); then the Agent's search asks from what it read.
 */
const journalQuery = z.object({
  by: z.enum(["code", "model"]),
  step: z
    .enum([
      "name",
      "name_and_town",
      "two_towns",
      "town_and_line",
      "town_and_fact",
      "wider_years",
      "town_alone",
    ])
    .nullable()
    .optional(),
  together: z.array(z.array(z.string())),
  without: z.array(z.string()).default([]),
  years: z.tuple([z.number(), z.number()]),
  passages: z.number(),
  pages: z.number(),
})
export type JournalQuery = z.infer<typeof journalQuery>

/** What a search of our journals matched, listed and opened. */
const journalsSearched = z.object({
  passages: z.number(),
  listed: z.number(),
  /** "weak": only a town alone found the pages listed. */
  strength: z.enum(["strong", "weak"]).nullable().optional(),
  /** Nothing listed: nothing held for the years, or nothing on the towns. */
  empty: z.enum(["years", "towns"]).nullable().optional(),
  /** Every question asked, in order; none while the search runs. */
  queries: z.array(journalQuery).optional(),
  /** None while the search runs. */
  opened: z.number().nullable().optional(),
  pages: z.array(journalPage).default([]),
})
export type JournalsSearched = z.infer<typeof journalsSearched>

/**
 * A passage cite found and checked for one attribute of one section: not in
 * store until the person presses Propose (studio/agent/src/answer/schemas.py, Finding).
 */
export const agentFinding = z.object({
  handle: z.string(),
  section_id: z.string(),
  attribute: findingFact,
  value: z.string(),
  date_words: z.string(),
  /** The document's own words, as cite's verifier aligned them. */
  quote: z.string(),
  /** Where it was found: the source's name and the document's title. */
  source: z.string(),
  title: z.string(),
  /** The page number printed on it, when known. */
  page: z.string().nullable().optional(),
  /** The document's date, when the source gives one. */
  date: z.string().nullable().optional(),
  url: z.string(),
  /**
   * How sure, 0 to 1: the checks that passed, counted by cite's code. It is
   * not a probability.
   */
  confidence: z.number(),
  checks: z
    .array(
      z.object({
        label: z.string(),
        passed: z.boolean(),
        note: z.string().default(""),
      })
    )
    .default([]),
  /** Below the cut-off, or the reviewer was not sure: shown, never proposed. */
  lead: z.boolean().default(false),
  flags: z
    .array(z.object({ flag: z.string(), reason: z.string() }))
    .default([]),
  places_matched: z.array(z.string()).default([]),
  places_given: z.array(z.string()).default([]),
  /** Store already holds this value, with this status: then it is not new. */
  in_store: z.enum(["accepted", "candidate", "rejected"]).nullable().optional(),
  proposable: z.boolean().default(true),
  not_proposable: z.string().nullable().optional(),
})
export type AgentFinding = z.infer<typeof agentFinding>

/**
 * A change asked for in words, as the Agent's code read it
 * (studio/agent/src/answer/schemas.py, ChangeOffer). Studio makes it on Approve through
 * its own writes; the Agent writes nothing.
 */
export const changeOffer = z.object({
  id: z.string(),
  kind: z.enum(["add", "move", "remove", "make", "rename", "edit"]),
  section_ids: z.array(z.string()).default([]),
  pipeline_id: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  attribute: z.string().nullable().optional(),
  value: z.string().nullable().optional(),
  /** Attached sections the change leaves alone. */
  left_out: z.array(z.string()).default([]),
  /** The Agent's sentence for what else happens or stays. */
  note: z.string().nullable().optional(),
  /** What each section was in when offered: checked again before the write. */
  basis: z
    .array(
      z.object({
        section_id: z.string(),
        pipeline_id: z.string().nullable().optional(),
      })
    )
    .default([]),
})
export type ChangeOffer = z.infer<typeof changeOffer>

/**
 * What can be done next about a line, as a button under it (Figma section
 * 34; studio/agent/src/answer/schemas.py, NextStep). A press spends and writes
 * nothing. search and add: the Agent answers with the search card or the
 * change card. show: Studio selects the section. set: Studio opens Edit.
 */
const nextStep = z.object({
  id: z.string(),
  kind: z.enum(["search", "add", "show", "set"]),
  /** The button's words, the Agent's: "Search our sources for the owner". */
  label: z.string(),
  section_id: z.string(),
  attribute: z.string().nullable().optional(),
  /** For add: the pipeline the section would go in. */
  pipeline_id: z.string().nullable().optional(),
})
export type NextStep = z.infer<typeof nextStep>

/** A search offered before it runs (studio/agent/src/answer/schemas.py, SearchOffer). */
export const searchOffer = z.object({
  id: z.string(),
  section_id: z.string(),
  attributes: z.array(z.string()),
  /** Every fact a source can be searched for here, for Add a fact. */
  searchable: z.array(z.string()).optional(),
  /** Asked for as well, and not something a source can be searched for. */
  left_out: z.array(z.string()).optional(),
  /** The name searched with the towns; none when it has none. */
  name: z.string().nullable().optional(),
  /** The years cite will read, [from, to], when known. */
  years: z.array(z.number()).default([]),
  places: z.array(z.string()).default([]),
  /** The towns are the Agent's, along the traced line. */
  from_line: z.boolean().default(false),
  /** False: nothing to search by yet; Search stays off. */
  ready: z.boolean().default(true),
  /**
   * Why these years: the person's (`asked`), between the last
   * map without the line and the first with it (`maps`), or no earlier map to
   * count back from (`open`). None in an offer saved before 2026-12-06.
   */
  years_basis: z
    .object({
      kind: z.enum(["asked", "maps", "open"]),
      first: z.number(),
      without: z.number().nullable().optional(),
      asked: z.array(z.number()).default([]),
    })
    .nullable()
    .optional(),
  /** What cite is told is not the answer, and who said so. */
  ruled_out: z
    .array(
      z.object({
        attribute: z.string(),
        value: z.string(),
        by: z.enum(["rejected", "asked"]),
      })
    )
    .default([]),
  /** The most pages the search may read. */
  pages: z.number().default(6),
  /**
   * What cite is told the line carries ("natural gas"), from its network's
   * entry. None in an offer saved before 2026-12-06.
   */
  line_type: z.string().nullable().optional(),
})
export type SearchOffer = z.infer<typeof searchOffer>

/**
 * A change to the view (studio/agent/src/answer/schemas.py, ViewChange): what
 * the screen shows, never the data. The sections are the set a rule found
 * across the network; Studio selects the ones the screen shows and words the
 * line itself, with its own counts.
 */
/** One part of a rule as a filter of the Filters panel or the switch, or none. */
const viewSetting = z.object({
  /** The part in the Agent's code's words. */
  words: z.string(),
  /**
   * Which filter says the same; none when Studio has no such filter. An answer
   * kept from before `size` named the network's own size fact: read as `size`.
   */
  filter: z
    .preprocess(
      (key) => (SIZE_FACTS.some((fact) => fact.key === key) ? "size" : key),
      z
        .enum([
          "state",
          "first_shown",
          "pipeline", // words: a key
          "lacking",
          "proposal_waiting",
          "size",
          "proposed_end",
          "length",
          "company",
        ])
        .nullable()
    )
    .optional(),
  value: z.string().nullable().optional(),
  low: z.number().nullable().optional(),
  high: z.number().nullable().optional(),
  /** The filter row that says it (version 4): the fact by the catalogue's key. */
  fact: z.string().nullable().optional(),
  comparison: z
    .enum([
      "is",
      "is-not",
      "any-of",
      "contains",
      "between",
      "at-least",
      "at-most",
      "unknown",
      "cited",
      "proposal-waiting",
    ])
    .nullable()
    .optional(),
  values: z.array(z.string()).optional(),
  /** The row sits in the "Any of these" group. */
  any_group: z.boolean().optional(),
  /** Why no row says this part, in Studio's words. */
  kept: z.string().nullable().optional(),
})
export type ViewSetting = z.infer<typeof viewSetting>

export const viewChange = z.object({
  id: z.string(),
  /** True: the person told the Agent to, so it is made on arrival. */
  told: z.boolean(),
  /** What the found set does to the selection; none when only the map moves. */
  select: z.enum(["replace", "add", "narrow", "drop"]).nullable().optional(),
  section_ids: z.array(z.string()).default([]),
  /** The rule in the Agent's code's words. */
  rule: z.string().default(""),
  /** The Agent's list was cut off: the set may be incomplete. */
  cut_short: z.boolean().default(false),
  /**
   * False: the settings came straight from the model, with no set found to
   * check them against (plan 2026-12-14-002, U3). Absent or true for
   * every answer that found its set.
   */
  found: z.boolean().optional(),
  /**
   * The network the question was asked on (its key, "gas"), set by the
   * Agent's code from the question. Studio makes the change only while it
   * shows that network. None in a thread from before (plan 2026-12-14-002,
   * C8): made as it always was.
   */
  network: z.string().nullable().optional(),
  /** Nothing found by several rules together: each rule alone. */
  parts: z
    .array(z.object({ words: z.string(), section_ids: z.array(z.string()) }))
    .default([]),
  /**
   * set: told to filter, and `settings` are what to set; the selection is
   * left alone. clear: every filter off. None, with settings: "Filter to
   * these" on a select answer.
   */
  filter: z.enum(["set", "clear"]).nullable().optional(),
  /** Each part of the rule, in order, as a filter or as none. */
  settings: z.array(viewSetting).default([]),
  /**
   * Something to look at, never to change: the view said back, why a section
   * is not on the screen, or a thing opened to read. The thing is the attached
   * one by id, or the person's words for it, found here by code or by name.
   */
  look: z
    .object({
      what: z.enum([
        "view",
        "why_hidden",
        "section",
        "sources",
        "pipeline", // words: a key
        "filters",
      ]),
      section_id: z.string().nullable().optional(),
      pipeline_id: z.string().nullable().optional(),
      named: z.string().nullable().optional(),
      /** sources: the fact, in the person's word. */
      attribute: z.string().nullable().optional(),
      /** view: what the screen showed with the question. */
      said: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  /** What the left list shows (version 4). */
  choose: z
    .object({
      kind: z.enum(["all", "unplaced", "pipeline"]),
      pipeline_id: z.string().nullable().optional(),
      named: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  /** The fact the table groups by; "none" for no grouping (version 4). */
  group: z.string().nullable().optional(),
  /**
   * How the map draws one pipeline; only the parts given change (version 4).
   * Its colour is no longer sent (colour_set, version 5); an old thread's
   * still reads.
   */
  style: z
    .object({
      pipeline_id: z.string().nullable().optional(),
      named: z.string().nullable().optional(),
      colour: z
        .enum(["teal", "slate", "brown", "pink", "olive", "navy"])
        .nullable()
        .optional(),
      hidden: z.boolean().nullable().optional(),
      label: z.boolean().nullable().optional(),
    })
    .nullable()
    .optional(),
  /**
   * Every line coloured by a fact, by the table's key for it ("owner",
   * "size"): for this person and this visit only (version 5, KTD9).
   */
  colour_by: z.object({ fact: z.string() }).nullable().optional(),
  /**
   * One set in the colour the person asked for: the sections given, a group
   * by id or by the person's words for it, or the selection as it is. `asked`
   * is a colour word the map has no colour for, drawn in the default (version
   * 5, KTD9).
   */
  colour_set: z
    .object({
      section_ids: z.array(z.string()).default([]),
      pipeline_id: z.string().nullable().optional(),
      named: z.string().nullable().optional(),
      selection: z.boolean().default(false),
      colour: mapColour,
      fade_others: z.boolean().default(false),
      asked: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  /** Where the map goes: a place's bounds, sections, a group, the selection. */
  fit: z
    .object({
      place: z.string().nullable().optional(),
      bounds: z
        .tuple([z.number(), z.number(), z.number(), z.number()])
        .nullable()
        .optional(),
      section_ids: z.array(z.string()).default([]),
      pipeline_id: z.string().nullable().optional(),
      selection: z.boolean().default(false),
    })
    .nullable()
    .optional(),
})
export type ViewChange = z.infer<typeof viewChange>

// A chat saved before 2026-12-06 calls a not_implemented statement "not_yet".
const LEGACY_KINDS: Record<string, string> = { not_yet: "not_implemented" }

const answerPiece = z.object({
  text: z.string(),
  kind: z.enum(["words", "value", "thing", "unknown", "proposed"]),
  ref: z.number().nullable().optional(),
  sources: z.array(z.number()).default([]),
})
export type AnswerPiece = z.infer<typeof answerPiece>

const answerLine = z.object({
  item: z.boolean(),
  pieces: z.array(answerPiece),
})
export type AnswerLine = z.infer<typeof answerLine>

export const agentStatement = z.object({
  kind: z.preprocess(
    (kind) => (typeof kind === "string" && LEGACY_KINDS[kind]) || kind,
    z.enum([
      // The answer in the Agent's own words; every value in it was read.
      "answer",
      "fact",
      "unknown",
      "set",
      "reading",
      "help",
      "clarify",
      "refusal",
      "greeting",
      "failure",
      "citation_request",
      // Worked out by code from what store holds, never a claim.
      "worked_out",
      // Somewhere to look, found by code by a fixed rule: "Not in store".
      "lead",
      // What cite found in the journals, not in store; with the passage.
      "finding",
      // What cite searched for and did not find.
      "searched",
      // One step of a search (corpus, the web, pages refused, values turned
      // down): shown inside the search card, folded, never as a notice.
      "search_step",
      // A search waits for the towns along the line.
      "ask_places",
      // A finding the person proposed, now a candidate claim in store; or a
      // pipeline the person proposed, now a line with proposed memberships.
      "proposed",
      // The attached sections could be proposed as one pipeline, on a button.
      "pipeline_offer",
      // The Edit form filled in from the person's words; a button opens it.
      "edit_offer",
      // Something the Agent cannot do yet: one fixed line for its topic.
      "not_implemented",
      // A change asked for in words, read by code: a card Studio makes on Approve.
      "change_offer",
      // A search offered before it runs: only Search starts it.
      "search_offer",
      // What came of a card, as the person's action reported it.
      "changed",
      // Who traced one section: code's sentence, the name read from store.
      "traced",
      // What the person asked earlier in this chat, listed by code in their words.
      "asked_before",
      // An earlier question asked again: code's line, then its answer read now.
      "asked_again",
      // A change to the view (the selection, where the map is): never the data.
      "view_change",
      // What a tool found, drawn as a widget (version 5): code's, from the tool.
      "widget",
    ])
  ),
  text: z.string(),
  refs: z.array(agentAnswerRef).default([]),
  lines: z.array(answerLine).optional(),
  attribute: z.string().nullable().optional(),
  /** For a citation request: what store would be asked (step 2 sends it). */
  request: z
    .object({
      feature_id: z.string(),
      attribute_keys: z.array(z.string()),
      priority: z.enum(["interactive", "background"]),
      /** The section's leads, as hints for the search. Never a claim. */
      hints: z
        .array(z.object({ rule: leadRule, text: z.string() }))
        .default([]),
    })
    .nullable()
    .optional(),
  /** For a lead: the rule that found it. */
  rule: leadRule.nullable().optional(),
  /** For a finding: the passage, the page and whether it may be proposed. */
  finding: agentFinding.nullable().optional(),
  /**
   * For a pipeline offer: the sections, and those already confirmed in a
   * pipeline (proposed too; they stay where they are until a person moves them).
   */
  pipeline: z
    .object({
      section_ids: z.array(z.string()),
      in_pipeline: z.array(z.string()).default([]),
    })
    .nullable()
    .optional(),
  /**
   * For an edit offer: what the Edit form opens with. Nothing is written until
   * the person saves the form.
   */
  edit: z
    .object({
      target: z.enum(["sections", "pipeline"]),
      feature_ids: z.array(z.string()),
      attribute: z.string(),
      value: z.string(),
    })
    .nullable()
    .optional(),
  /** For a change offer: the change, for Studio to make on Approve. */
  change: changeOffer.nullable().optional(),
  /** For a search offer: the search, for Studio to start on Search. */
  search: searchOffer.nullable().optional(),
  /** For a view change: the change, for Studio to make as a click would. */
  view: viewChange.nullable().optional(),
  /** For a widget: what Studio draws (widget-spec.ts). */
  widget: widgetSpec.nullable().optional(),
  /** What a search of our journals matched, listed and opened. */
  journals: journalsSearched.nullable().optional(),
  // A web step's searches, in answers saved before 2026-12-27.
  queries: z.array(z.string()).optional(),
  /** For an unknown or a lead: what can be done next, as buttons under it. */
  way: z.array(nextStep).optional(),
  /** A lead with a next step: its second line, in grey (Figma section 34). */
  note: z.string().nullable().optional(),
})

export const agentAnswer = z.object({
  // 2 added what cite finds, 3 a change to the view, 5 widgets; a thread keeps the
  // version each answer was saved with.
  version: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  checked: z.boolean(),
  statements: z.array(agentStatement),
  /**
   * A follow-up: nothing was attached, so the answer is about these, the
   * things of the person's last question, read again for this one.
   */
  carried: z.array(agentAnswerRef).default([]),
})

export type AgentAnswer = z.infer<typeof agentAnswer>
export type AgentStatement = z.infer<typeof agentStatement>
export type AgentAnswerRef = z.infer<typeof agentAnswerRef>

/** Store's attribute keys as Studio names them. */
export const ATTRIBUTE_LABEL: Record<string, string> = {
  owner: "Owner",
  operator: "Operator",
  name: "Name",
  ...Object.fromEntries(SIZE_FACTS.map((f) => [f.key, f.attribute])),
  status: "Status",
  route: "Geometry",
}
