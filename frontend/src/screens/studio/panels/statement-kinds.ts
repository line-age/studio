import type { AgentStatement } from "@/data/agent/answer"

type StatementKind = AgentStatement["kind"]

/**
 * How a statement of each kind is drawn (Figma sections 28 to 36):
 *  - change-card, search-card: a card that says it all; its title is the
 *    sentence (sections 28, 29);
 *  - edit-line: the Edit form filled in, a line, since opening it writes
 *    nothing (section 36, board B);
 *  - view-line: a change to the view, Studio's own line and buttons
 *    (section 33);
 *  - way-on: a lead with a way on, a block of its own: the line, why in grey,
 *    the buttons (section 34, board A);
 *  - notice: a fixed line standing alone (section 28, board C 5);
 *  - sentence: the sentence, with its links and what it rests on.
 * A card or a line whose payload did not come is drawn as a sentence.
 */
type Drawn =
  | "change-card"
  | "search-card"
  | "edit-line"
  | "view-line"
  | "way-on"
  | "notice"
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
}
