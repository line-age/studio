import { StatusWord } from "@/components/status-word"
import { formatCount, plural } from "@/data/derive"

const FIRST = 6

/**
 * What a value typed for several sections changes, before it is saved (Figma
 * ChangeLine, `690:7334`): one line for each value held now, with what it
 * becomes and on how many sections, Unknown first.
 */
export function ChangeLines({
  to,
  known,
  unknown,
  adds = false,
}: {
  /** The new value, as it will read. */
  to: string
  /** Every value that changes, with how many sections have it. */
  known: readonly { value: string; count: number }[]
  /** How many sections are Unknown now. */
  unknown: number
  /** The fact holds several values at once: the new one joins them. */
  adds?: boolean
}) {
  const rest = known.slice(FIRST)
  const more = rest.reduce((sum, { count }) => sum + count, 0)
  return (
    <div className="flex flex-col gap-1">
      <ul aria-label="What changes" className="flex flex-col gap-1">
        {unknown > 0 && <Line from={null} to={to} count={unknown} />}
        {known.slice(0, FIRST).map(({ value, count }) => (
          <Line
            key={value}
            from={value}
            to={adds ? `${value}, ${to}` : to}
            count={count}
          />
        ))}
        {rest.length > 0 && (
          <Line
            from={plural(rest.length, "more value")}
            to={adds ? `${to} added` : to}
            count={more}
          />
        )}
      </ul>
      {known.length > 0 && (
        <p className="type-micro text-muted-foreground">
          The earlier values are kept.
        </p>
      )}
    </div>
  )
}

function Line({
  from,
  to,
  count,
}: {
  from: string | null
  to: string
  count: number
}) {
  return (
    <li className="flex items-baseline gap-1.5 type-label">
      <span className="min-w-0 break-words text-muted-foreground">
        {from ?? <StatusWord kind="unknown" />}
      </span>
      <span aria-hidden className="text-muted-foreground">
        →
      </span>
      <span className="sr-only">becomes</span>
      <span className="min-w-0 flex-1 type-label-strong break-words text-strong-foreground">
        {to}
      </span>
      <span className="shrink-0 type-micro text-muted-foreground">
        {`${formatCount(count)} ${count === 1 ? "section" : "sections"}`}
      </span>
    </li>
  )
}
