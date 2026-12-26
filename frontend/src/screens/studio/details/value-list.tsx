import { useState, type ReactNode } from "react"

import { StatusWord } from "@/components/status-word"
import { plural } from "@/data/derive"

const FIRST = 8
const MORE = 50

/**
 * Every value many sections have for one attribute, with how many have each,
 * most common first and Unknown last (Figma `429:5360`, design 1). Eight
 * show, then "Show n more values".
 */
export function ValueList({
  label,
  known,
  unknown,
}: {
  /** The attribute, for the list's spoken name: "Values of Diameter". */
  label: string
  /** Every value with how many sections have it, most common first. */
  known: readonly { value: string; count: number }[]
  /** How many sections have it Unknown. */
  unknown: number
}) {
  const [shown, setShown] = useState(FIRST)
  const next = Math.min(known.length - shown, MORE)
  return (
    <div className="my-1 flex flex-col gap-1 rounded-md bg-band px-2.5 py-1.5">
      <ul aria-label={`Values of ${label}`} className="flex flex-col gap-1">
        {known.slice(0, shown).map(({ value, count }) => (
          <ValueLine key={value} count={count}>
            {value}
          </ValueLine>
        ))}
        {unknown > 0 && (
          <ValueLine count={unknown}>
            <StatusWord kind="unknown" />
          </ValueLine>
        )}
      </ul>
      {next > 0 && (
        <button
          type="button"
          onClick={() => setShown(shown + MORE)}
          className="self-start rounded-sm type-meta text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {`Show ${plural(next, "more value")}`}
        </button>
      )}
    </div>
  )
}

function ValueLine({
  count,
  children,
}: {
  count: number
  children: ReactNode
}) {
  return (
    <li className="flex items-baseline gap-2">
      <span className="min-w-0 flex-1 type-label break-words text-strong-foreground">
        {children}
      </span>{" "}
      <span className="shrink-0 type-micro text-muted-foreground">
        {plural(count, "section")}
      </span>
    </li>
  )
}
