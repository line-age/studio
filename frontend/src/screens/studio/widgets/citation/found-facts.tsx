import { useState } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { StatusWord } from "@/components/status-word"

import { LINK } from "./card-frame"

/** A page a fact was found on. */
export type FoundSource = {
  /** "Example Gas Journal, p. 41". */
  name: string
  /** The page's own words. */
  quote: string
  /** Its page; none says "No link". */
  url?: string
}

/** One fact a search found, as its line on the card. */
export type FoundFact = {
  key: string
  /** "Owner". */
  label: string
  /** "Harlow Gas Company". */
  value: string
  sources: readonly FoundSource[]
  /** Whether Accept takes it; none when it cannot be accepted. */
  ticked?: boolean
  /** What came of it: being saved, accepted, or declined. */
  state?: "saving" | "accepted" | "declined"
  /** Where it is saved, why it is only a lead, or why it was not saved. */
  note?: string
}

/** A page's name as a link that opens it in a new tab. */
function SourceLink({ source }: { source: FoundSource }) {
  if (!source.url)
    return (
      <span className="type-micro text-muted-foreground">
        {source.name}. No link
      </span>
    )
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noreferrer"
      className={`self-start ${LINK} type-micro`}
    >
      {source.name}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

/**
 * What a search found, a line per fact (Figma `693:7530`): its value, each page
 * that gives it as a link, and a tick for what Accept takes. A lead has no tick
 * and says why. The pages' own words open under them.
 */
export function FoundFacts({
  facts,
  onTick,
}: {
  facts: readonly FoundFact[]
  /** A fact ticked or taken off; none while nothing can be accepted. */
  onTick?: (key: string, ticked: boolean) => void
}) {
  const [quotes, setQuotes] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <ul
        aria-label="What it found"
        className="flex flex-col gap-2 rounded-md bg-band px-2 py-2"
      >
        {facts.map((fact) => (
          <li key={fact.key} className="flex items-start gap-2">
            {fact.ticked !== undefined && (
              <Checkbox
                className="mt-0.5"
                aria-label={`${fact.label}: ${fact.value}`}
                checked={fact.ticked}
                disabled={!onTick}
                onCheckedChange={(on) => onTick?.(fact.key, on)}
              />
            )}
            <span className="w-16 shrink-0 type-label text-muted-foreground">
              {fact.label}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="type-label-strong text-strong-foreground">
                {fact.value}
              </span>
              {fact.sources.map((source, i) => (
                <div key={i} className="flex flex-col">
                  {quotes && (
                    <q className="type-micro text-foreground">{source.quote}</q>
                  )}
                  <SourceLink source={source} />
                </div>
              ))}
              {fact.note && (
                <span className="type-micro text-muted-foreground">
                  {fact.note}
                </span>
              )}
            </div>
            {fact.state === "accepted" ? (
              <StatusWord kind="cited" />
            ) : fact.state ? (
              <span className="type-micro text-muted-foreground">
                {fact.state === "saving" ? "Saving" : "Declined"}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      <button
        type="button"
        aria-expanded={quotes}
        onClick={() => setQuotes((on) => !on)}
        className={`self-start ${LINK}`}
      >
        {quotes ? "Hide the quotes" : "Show the quotes"}
      </button>
    </div>
  )
}
