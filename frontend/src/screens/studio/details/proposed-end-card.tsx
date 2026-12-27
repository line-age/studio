import type { ReactNode } from "react"

import { StatusWord } from "@/components/status-word"
import { foundWords, roleWords } from "@/data/evidence"
import type { Citation } from "@/data/schema"

import { QuoteCard } from "./quote-card"

/**
 * A proposed link to a line traced as gone, opened under its row in
 * Details (Figma board H, `513:6581`): what confirming it would do, the map
 * that last shows the line and the one that leaves it out, who proposed it
 * and how well the two lines agree. `children` are its buttons; a link that
 * is not decided here has none.
 */
export function ProposedEndCard({
  label,
  says,
  score,
  citations,
  proposer,
  note,
  children,
}: {
  /** The row above, for the card's spoken name: "Same as". */
  label: string
  /** What the link says of the section: "Ends this section". */
  says: string
  /** How well the two lines agree, 0 to 1. */
  score: number
  /** The maps: the last that shows the line, the first that does not. */
  citations: readonly Citation[]
  /** The tool that proposed it; never a person. */
  proposer?: string
  /** What confirming and rejecting do, or why it is not decided here. */
  note: string
  /** Confirm and Reject. */
  children?: ReactNode
}) {
  return (
    <div
      role="group"
      aria-label={`Proposed link, ${label}`}
      className="flex flex-col gap-2 rounded-lg bg-band p-2.5"
    >
      <p className="flex flex-wrap items-baseline gap-x-1.5 type-meta text-muted-foreground">
        <span className="min-w-0 type-label-strong break-words text-strong-foreground">
          {says}
        </span>
        <StatusWord kind="proposed" />
        <span>score {String(Number(score.toFixed(2)))}</span>
      </p>
      {citations.length > 0 && (
        <ol className="flex flex-col gap-1.5">
          {citations.map((citation, n) => (
            <QuoteCard
              key={citation.id ?? n}
              source={citation.source}
              where={citation.locator}
              role={roleWords(citation.role)}
              map
            />
          ))}
        </ol>
      )}
      {proposer && (
        <p className="type-micro text-muted-foreground">
          Proposed by {foundWords(proposer)}
        </p>
      )}
      <p className="type-micro text-muted-foreground">{note}</p>
      {children}
    </div>
  )
}
