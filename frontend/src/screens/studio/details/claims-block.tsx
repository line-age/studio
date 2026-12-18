import { Fragment, useState, type ReactNode } from "react"

import {
  BY_HAND_SOURCE,
  citedCount,
  formatValid,
  roleWords,
  shortDay,
} from "@/data/evidence"
import type { ClaimEntry } from "@/data/schema"

import { CitationLine } from "./citation-line"
import { ClaimLine } from "./claim-line"

/** How many citations of a claim show before "Show n more". */
const SHOWN = 3

/** "1 source", "7 sources"; a value typed by hand cites none. */
function sourcesWords(entry: ClaimEntry): string {
  const n = citedCount(entry.citations)
  if (n === 0) return "Entered by hand"
  return n === 1 ? "1 source" : `${n} sources`
}

function stateOf(entry: ClaimEntry): "cited" | "proposed" | "by hand" {
  if (entry.state === "proposed") return "proposed"
  return citedCount(entry.citations) === 0 ? "by hand" : "cited"
}

/**
 * A fact's claims, opened in place under its row (Figma ClaimsBlock,
 * `8:549`). It folds at three levels: the row, each claim, each citation.
 * Accepted claims come before proposed ones; the first is open. Three
 * citations show, then "Show n more"; a citation's words show on its click,
 * one at a time. A proposed claim, open, says who found it and when, then
 * what `decide` gives it (Accept and Reject). `children` close the block:
 * Edit, or why the fact does not edit.
 */
export function ClaimsBlock({
  label,
  entries,
  empty,
  decide,
  children,
}: {
  /** The fact, for the block's spoken name: "Claims of Diameter". */
  label: string
  /** Every claim behind the row, accepted first. */
  entries: readonly ClaimEntry[]
  /** What to say when there is no claim at all. */
  empty?: string
  /**
   * The buttons that decide a proposed claim, given the claim and its place
   * among the proposed ones; none where nothing is decided here.
   */
  decide?: (entry: ClaimEntry, index: number) => ReactNode
  children?: ReactNode
}) {
  const [openClaim, setOpenClaim] = useState<number | null>(0)
  const [openCitation, setOpenCitation] = useState<string | null>(null)
  const [showAll, setShowAll] = useState<ReadonlySet<number>>(new Set())
  return (
    <div
      role="group"
      aria-label={`Claims of ${label}`}
      className="flex flex-col gap-1.5 rounded-lg bg-band p-1.75"
    >
      {entries.length === 0 && empty && (
        <p className="type-micro text-muted-foreground">{empty}</p>
      )}
      {entries.map((entry, i) => {
        const open = openClaim === i
        const proposed = entry.state === "proposed"
        // Its place among the proposed claims, as a decision names it.
        const proposal = entries
          .slice(0, i)
          .filter((e) => e.state === "proposed").length
        const all = showAll.has(i)
        const citations = entry.citations.filter(
          (c) => c.source !== BY_HAND_SOURCE
        )
        const shown = all ? citations : citations.slice(0, SHOWN)
        return (
          <Fragment key={entry.id ?? i}>
            {i > 0 && <div className="h-px bg-border-subtle" />}
            <ClaimLine
              value={entry.value}
              state={stateOf(entry)}
              period={entry.valid ? formatValid(entry.valid) : undefined}
              sources={sourcesWords(entry)}
              open={open}
              onToggle={() => setOpenClaim(open ? null : i)}
            />
            {open && citations.length > 0 && (
              <ol className="flex flex-col gap-0.75 pl-4.5">
                {shown.map((citation, n) => {
                  const key = `${i}-${n}`
                  return (
                    <CitationLine
                      key={key}
                      number={n + 1}
                      role={roleWords(citation.role)}
                      source={citation.source}
                      where={citation.locator}
                      quote={citation.quote}
                      open={openCitation === key}
                      onToggle={() =>
                        setOpenCitation(openCitation === key ? null : key)
                      }
                    />
                  )
                })}
                {!all && citations.length > SHOWN && (
                  <li className="pt-0.5 pl-1">
                    <button
                      type="button"
                      onClick={() => setShowAll(new Set(showAll).add(i))}
                      className="rounded-sm type-micro text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      Show {citations.length - SHOWN} more
                    </button>
                  </li>
                )}
              </ol>
            )}
            {open && proposed && entry.foundBy && (
              <p className="pl-4.5 type-micro text-muted-foreground">
                Found by {entry.foundBy}
                {entry.madeAt ? `, ${shortDay(entry.madeAt)}` : ""}
              </p>
            )}
            {open && proposed && decide?.(entry, proposal)}
          </Fragment>
        )
      })}
      {children}
    </div>
  )
}
