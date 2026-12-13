import { cn } from "@/lib/utils"

/**
 * One citation on one line (Figma CitationLine, `8:500`): its number, what
 * it does for the claim ("Shown on", "States", "Not on"), the source and
 * where in it. Its quoted words show only once the line is clicked; a
 * second click hides them. No Open link.
 */
export function CitationLine({
  number,
  role,
  source,
  where,
  quote,
  open = false,
  onToggle,
}: {
  number: number
  /** What the source does for the claim; none when not recorded. */
  role?: string
  source: string
  /** Where in the source: a page, a grid reference. */
  where?: string
  /** The source's own words; a line without any does not open. */
  quote?: string
  open?: boolean
  onToggle?: () => void
}) {
  const line = (
    <>
      <span className="w-2.5 shrink-0 type-micro text-muted-foreground">
        {number}
      </span>
      <span className="w-14.5 shrink-0 truncate type-micro text-muted-foreground">
        {role}
      </span>
      <span className="min-w-0 type-meta break-words text-strong-foreground">
        {source}
      </span>
      {where && (
        <span className="shrink-0 type-micro text-muted-foreground">
          {where}
        </span>
      )}
    </>
  )
  const lineClass = "flex w-full items-center gap-1.5 rounded-sm px-1 py-px"
  if (!quote) return <li className={lineClass}>{line}</li>
  return (
    <li className="flex flex-col gap-0.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={cn(
          lineClass,
          "text-left outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring",
          open && "bg-background hover:bg-background"
        )}
      >
        {line}
      </button>
      {open && (
        <p className="pr-1 pb-0.5 pl-4.5 type-micro text-strong-foreground">
          {quote}
        </p>
      )}
    </li>
  )
}
