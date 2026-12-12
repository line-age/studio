import type { ReactNode } from "react"

import { Hint } from "@/components/hint"

import { emptyWords } from "./empty-words"

type Kind =
  /**
   * A search found nothing. `insideFilters`: the filters are on; with nothing
   * typed, it is they that leave nothing.
   */
  | { kind: "no-matches"; query: string; insideFilters?: boolean }
  /** A list empty until someone adds to it; `children` says how. */
  | { kind: "nothing-yet"; things: string; children?: ReactNode }
  /** Studio cannot do this here yet. */
  | { kind: "not-offered" }

/**
 * What an empty place says: one sentence of three kinds, from
 * `empty-words.ts`, so the same emptiness reads the same everywhere (plan
 * 008, 2.1; Figma section 41, board G). A search's answer is announced.
 */
export function EmptyState(props: Kind & { className?: string }) {
  if (props.kind === "no-matches") {
    const q = props.query.trim()
    return (
      <Hint role="status" className={props.className}>
        {!props.insideFilters
          ? emptyWords.noMatches(q)
          : q === ""
            ? emptyWords.noFilterMatches
            : emptyWords.noMatchesInFilters(q)}
      </Hint>
    )
  }
  if (props.kind === "nothing-yet")
    return (
      <Hint className={props.className}>
        {emptyWords.nothingYet(props.things)}
        {props.children ? " " : ""}
        {props.children}
      </Hint>
    )
  return <Hint className={props.className}>{emptyWords.notOffered}</Hint>
}
