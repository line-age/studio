/**
 * One citation of a change in History, on one line (Figma CitationLine,
 * `8:500`): its number, what it does for the claim ("Shown on", "States",
 * "Not on"), the source, which opens its page where it has one, and where
 * in it. In Details a source is a `QuoteCard`.
 */
export function CitationLine({
  number,
  role,
  source,
  where,
  href,
}: {
  number: number
  /** What the source does for the claim; none when not recorded. */
  role?: string
  source: string
  /** Where in the source: a page, a grid reference. */
  where?: string
  /** The source's page. */
  href?: string
}) {
  return (
    <li className="flex w-full items-center gap-1.5 rounded-sm px-1 py-px">
      <span className="w-2.5 shrink-0 type-micro text-muted-foreground">
        {number}
      </span>
      <span className="w-14.5 shrink-0 truncate type-micro text-muted-foreground">
        {role}
      </span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 rounded-sm type-meta break-words text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {source}
        </a>
      ) : (
        <span className="min-w-0 type-meta break-words text-strong-foreground">
          {source}
        </span>
      )}
      {where && (
        <span className="shrink-0 type-micro text-muted-foreground">
          {where}
        </span>
      )}
    </li>
  )
}
