import { useState, type ReactNode } from "react"

import {
  BY_HAND_SOURCE,
  citedCount,
  formatValid,
  foundWords,
  roleWords,
  shortDay,
  valueWords,
} from "@/data/evidence"
import type { Citation, ClaimEntry } from "@/data/schema"

import { ClaimLine } from "./claim-line"
import { QuoteCard } from "./quote-card"

/** How many sources of a claim show before "Show n more sources". */
const SHOWN = 2

/**
 * The reader's own day of a time store gives ("2026-12-18T23:49:00Z" read in
 * Europe is 19 Dec), as History says it; a bare day stays that day.
 */
function localDay(at: string): string {
  const when = new Date(at)
  if (at.length <= 10 || Number.isNaN(when.getTime())) return shortDay(at)
  const two = (n: number) => String(n).padStart(2, "0")
  return shortDay(
    `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}`
  )
}

/**
 * Who accepted a found claim and when, then who found it (Figma `224:1508`,
 * frame B): "Accepted by You, 19 Dec 2026. Found by the Agent, 3 Dec 2026."
 */
function acceptedWords(entry: ClaimEntry): string {
  const who = entry.acceptedBy === "You" ? "you" : entry.acceptedBy
  const by = `Accepted by ${who}${entry.acceptedAt ? `, ${localDay(entry.acceptedAt)}` : ""}.`
  return entry.foundBy
    ? `${by} Found by ${foundWords(entry.foundBy, entry.madeAt)}.`
    : by
}

/** Whether the source is a map: said by its kind, its role or its as-of date. */
function isMap(citation: Citation): boolean {
  return (
    citation.sourceKind === "map_sheet" ||
    citation.role === "map_shows" ||
    citation.role === "map_omits" ||
    citation.asOf !== undefined
  )
}

function stateOf(entry: ClaimEntry): "cited" | "proposed" | "by hand" {
  if (entry.state === "proposed") return "proposed"
  return citedCount(entry.citations) === 0 ? "by hand" : "cited"
}

/**
 * A fact's claims, opened in place under its row (Figma `387:3378`, design
 * 1). Accepted claims come before proposed ones, and each shows its sources
 * as cards with their own words: nothing more to press. Two sources show,
 * then "Show n more sources". A lone claim whose value the row already says
 * does not repeat it. A proposed claim says who found it and when, then
 * what `decide` gives it (Accept and Reject). `children` close the
 * block: Try again, or a link to where the fact is set.
 */
export function ClaimsBlock({
  label,
  entries,
  said,
  empty,
  decide,
  children,
}: {
  /** The fact, for the block's spoken name: "Claims of Owner". */
  label: string
  /** Every claim behind the row, accepted first. */
  entries: readonly ClaimEntry[]
  /** The value the row above says, in the same words. */
  said?: string | null
  /** What to say when there is no claim at all. */
  empty?: string
  /**
   * The buttons that decide a proposed claim, given the claim and its place
   * among the proposed ones; none where nothing is decided here.
   */
  decide?: (entry: ClaimEntry, index: number) => ReactNode
  children?: ReactNode
}) {
  const [showAll, setShowAll] = useState<ReadonlySet<number>>(new Set())
  return (
    <div
      role="group"
      aria-label={`Claims of ${label}`}
      className="flex flex-col gap-2.5 rounded-lg bg-band p-2.5"
    >
      {entries.length === 0 && empty && (
        <p className="type-micro text-muted-foreground">{empty}</p>
      )}
      {entries.map((entry, i) => {
        const proposed = entry.state === "proposed"
        // Its place among the proposed claims, as a decision names it.
        const proposal = entries
          .slice(0, i)
          .filter((e) => e.state === "proposed").length
        const value = valueWords(label, entry.value)
        const all = showAll.has(i)
        const citations = entry.citations.filter(
          (c) => c.source !== BY_HAND_SOURCE
        )
        const shown = all ? citations : citations.slice(0, SHOWN)
        return (
          // Keyed by the claim, not its place: one decided must not hand its
          // buttons to the next.
          <div
            key={entry.id ?? `${entry.state}-${entry.value}`}
            className="flex flex-col gap-2 not-first:border-t not-first:border-border not-first:pt-2.5"
          >
            <ClaimLine
              value={entries.length === 1 && value === said ? undefined : value}
              state={stateOf(entry)}
              period={entry.valid ? formatValid(entry.valid) : undefined}
            />
            {citations.length > 0 && (
              <ol className="flex flex-col gap-1.5">
                {shown.map((citation, n) => (
                  <QuoteCard
                    key={citation.id ?? n}
                    quote={citation.quote}
                    source={citation.source}
                    where={citation.locator}
                    role={
                      citation.role === "states" && citation.quote
                        ? undefined
                        : roleWords(citation.role)
                    }
                    map={isMap(citation)}
                  />
                ))}
              </ol>
            )}
            {!all && citations.length > SHOWN && (
              <button
                type="button"
                onClick={() => setShowAll(new Set(showAll).add(i))}
                className="self-start rounded-sm type-meta text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                Show {citations.length - SHOWN} more{" "}
                {citations.length - SHOWN === 1 ? "source" : "sources"}
              </button>
            )}
            {!proposed && entry.acceptedBy && (
              <p className="type-micro text-muted-foreground">
                {acceptedWords(entry)}
              </p>
            )}
            {proposed && entry.foundBy && (
              <p className="type-micro text-muted-foreground">
                Found by {foundWords(entry.foundBy, entry.madeAt)}
              </p>
            )}
            {proposed && decide?.(entry, proposal)}
          </div>
        )
      })}
      {children}
    </div>
  )
}
