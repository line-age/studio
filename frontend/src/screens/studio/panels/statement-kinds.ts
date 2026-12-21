import type { AgentStatement } from "@/data/agent/answer"

type StatementKind = AgentStatement["kind"]

/**
 * How a statement of each kind is drawn (redesign Figma, the Agent's three
 * parts): a waiting row for what saves or costs, a done line for what was
 * done or cannot be, the sentence for the answer itself.
 *  - change-card, search-card: a waiting row whose title is the sentence
 *    (WaitingRow; a search then the working line, then a done line);
 *  - edit-line: the Edit form filled in, a done line;
 *  - view-line: a change to the view, a done line with Undo, Select or Clear;
 *  - way-on: a lead with a next step, a done line with the way as its word;
 *  - notice: a fixed line, a done line standing alone;
 *  - widget: what a tool found, in the widget shell (Figma `115:1700`);
 *  - sentence: the sentence, with its links and what it rests on.
 * A row or a line whose payload did not come is drawn as a sentence.
 */
type Drawn =
  | "change-card"
  | "search-card"
  | "edit-line"
  | "view-line"
  | "way-on"
  | "notice"
  | "widget"
  | "sentence"

interface KindRow {
  drawn: Drawn
  /**
   * The whole answer when it comes: a fixed line, an answer in the Agent's own
   * words, or one about the chat itself; read as written, never cut up by
   * section.
   */
  whole: boolean
  /** A word set before the sentence, in grey. */
  prefix?: string
  /** What the prefix means, shown on hover or focus. */
  means?: string
}

/**
 * One row per kind of statement. A new kind fails the type check here until
 * it says how it is drawn and whether it is the whole answer.
 */
export const STATEMENT_KINDS: Record<StatementKind, KindRow> = {
  answer: { drawn: "sentence", whole: true },
  fact: { drawn: "sentence", whole: false },
  unknown: { drawn: "sentence", whole: false },
  set: { drawn: "sentence", whole: false },
  reading: { drawn: "sentence", whole: false },
  help: { drawn: "sentence", whole: true },
  clarify: { drawn: "sentence", whole: true },
  refusal: { drawn: "notice", whole: true },
  greeting: { drawn: "sentence", whole: true },
  failure: { drawn: "notice", whole: true },
  citation_request: { drawn: "sentence", whole: false },
  worked_out: {
    drawn: "sentence",
    whole: false,
    prefix: "Inferred",
    means:
      "Concluded from what store holds, such as which maps show the line. No source states this, so it is not a claim.",
  },
  lead: { drawn: "way-on", whole: false, prefix: "Lead, not a fact" },
  finding: { drawn: "sentence", whole: false },
  searched: { drawn: "notice", whole: false },
  search_step: { drawn: "sentence", whole: false },
  ask_places: { drawn: "sentence", whole: false },
  proposed: { drawn: "sentence", whole: false },
  pipeline_offer: { drawn: "sentence", whole: false },
  edit_offer: { drawn: "edit-line", whole: true },
  not_implemented: { drawn: "notice", whole: true },
  change_offer: { drawn: "change-card", whole: false },
  search_offer: { drawn: "search-card", whole: false },
  changed: { drawn: "sentence", whole: false },
  traced: { drawn: "sentence", whole: false },
  asked_before: { drawn: "sentence", whole: true },
  asked_again: { drawn: "sentence", whole: true },
  view_change: { drawn: "view-line", whole: false },
  widget: { drawn: "widget", whole: false },
}

type Payload<K extends keyof AgentStatement> = NonNullable<AgentStatement[K]>

/** What a statement is drawn as, with the payload that part needs. */
type StatementPart =
  | { part: "change-card"; title: string; offer: Payload<"change"> }
  | { part: "search-card"; title: string; offer: Payload<"search"> }
  | {
      part: "edit-line"
      text: string
      note: AgentStatement["note"]
      offer: Payload<"edit">
    }
  | { part: "view-line"; change: Payload<"view"> }
  | { part: "way-on"; line: string; note: string; ways: Payload<"way"> }
  | { part: "notice" }
  | { part: "widget"; spec: Payload<"widget"> }
  | { part: "sentence" }

/**
 * The one place that decides what draws a statement: its kind's row in
 * STATEMENT_KINDS, and whether the payload that part needs came. A row or a
 * line whose payload did not come is drawn as a sentence.
 */
export function partFor(s: AgentStatement): StatementPart {
  switch (STATEMENT_KINDS[s.kind].drawn) {
    case "change-card":
      return s.change
        ? { part: "change-card", title: s.text, offer: s.change }
        : { part: "sentence" }
    case "search-card":
      return s.search
        ? { part: "search-card", title: s.text, offer: s.search }
        : { part: "sentence" }
    case "edit-line":
      return s.edit
        ? { part: "edit-line", text: s.text, note: s.note, offer: s.edit }
        : { part: "sentence" }
    case "view-line":
      return s.view
        ? { part: "view-line", change: s.view }
        : { part: "sentence" }
    case "way-on":
      return s.note && s.way?.length
        ? { part: "way-on", line: s.text, note: s.note, ways: s.way }
        : { part: "sentence" }
    case "notice":
      return { part: "notice" }
    case "widget":
      return s.widget
        ? { part: "widget", spec: s.widget }
        : { part: "sentence" }
    case "sentence":
      return { part: "sentence" }
  }
}
