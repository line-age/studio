/*
 * Every empty place in Studio says one of three things, worded here and
 * nowhere else (plan 008, 2.1; guide "Words"; Figma section 41, board G):
 * no matches, a search found nothing, and says what was typed; nothing yet,
 * a list empty until someone adds to it, followed by how; not offered,
 * Studio cannot do this here yet. `empty-words.guard.test.ts` fails a
 * sentence of these kinds written anywhere else.
 */

/** What was typed, trimmed; nothing when only spaces were. */
const typed = (query: string) => query.trim()

export const emptyWords = {
  /** "Nothing matches “zz”."; with nothing typed, "Nothing matches." */
  noMatches: (query: string) =>
    typed(query) ? `Nothing matches “${typed(query)}”.` : "Nothing matches.",
  /** A search that finds something, but only outside the filters. */
  noMatchesInFilters: (query: string) =>
    `Nothing inside the filters matches “${typed(query)}”.`,
  /** The filters leave nothing, and nothing was typed. */
  noFilterMatches: "Nothing matches the filters.",
  /** "No sections yet."; the sentence after it says how to add one. */
  nothingYet: (things: string) => `No ${things} yet.`,
  /** A field or action Studio cannot write here yet. */
  notOffered: "Not editable yet.",
} as const
