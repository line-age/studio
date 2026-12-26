import { Icon } from "@/components/icons/icon"

/**
 * One source of a claim in Details (Figma `387:3378`, design 1): its own
 * words first, then the source and where in it. What a source does shows
 * where the words do not say it: "Shown on", "Not on".
 */
export function QuoteCard({
  quote,
  source,
  where,
  role,
  map = false,
}: {
  /** The source's own words; a source without any shows its name alone. */
  quote?: string
  source: string
  /** Where in the source: a page, a grid reference. */
  where?: string
  /** What the source does for the claim: "Shown on", "Not on". */
  role?: string
  /** The source is a map, not a text. */
  map?: boolean
}) {
  return (
    <li className="flex flex-col gap-1.5 rounded-md border border-border-subtle bg-background px-2.5 py-2">
      {quote && (
        <blockquote className="type-label break-words text-strong-foreground">
          “{quote.replace(/^["“]([^"“”]*)["”]$/, "$1")}”
        </blockquote>
      )}
      <div className="flex items-start gap-1.5 type-meta text-muted-foreground">
        <Icon name={map ? "map" : "source"} className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 break-words">
          {role && `${role} `}
          <span className="text-foreground">{source}</span>
        </span>
        {where && <span className="max-w-1/2 text-right">{where}</span>}
      </div>
    </li>
  )
}
