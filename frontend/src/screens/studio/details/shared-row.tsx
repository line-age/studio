import { useId, useState } from "react"

import { Icon } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"
import { Unfold } from "@/components/unfold"
import { formatCount } from "@/data/derive"
import { cn } from "@/lib/utils"

const LISTED = 8

const countWords = (n: number) =>
  n === 1 ? "1 section" : `${formatCount(n)} sections`

/**
 * One attribute of many sections, on one line (Figma `429:5360`, design 1):
 * the most common value, how many others there are, and how many sections
 * have it Unknown. A press lists every value with its count. It has no box,
 * since nothing in it can be edited.
 */
export function SharedRow({
  label,
  known,
  unknown,
  says,
}: {
  /** The attribute. */
  label: string
  /** Every value with how many sections have it, most common first. */
  known: readonly { value: string; count: number }[]
  /** How many sections have it Unknown. */
  unknown: number
  /** Said in place of the most common value and the count of others: "1931 to 1937". */
  says?: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const name = (
    <span className="w-18 shrink-0 type-label text-foreground">{label}</span>
  )
  if (known.length === 0)
    return (
      <div className="flex min-h-control-xs items-center gap-1.5">
        {name}
        <StatusWord kind="unknown" />
      </div>
    )
  const others = known.length - 1
  const rest = known.slice(LISTED)
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className="-mx-1.5 flex min-h-control-xs w-[calc(100%+var(--spacing)*3)] items-center gap-1.5 rounded-md px-1.5 text-left outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {name}{" "}
        <span className="flex min-w-0 flex-1 items-baseline gap-1.25">
          <span
            title={says ?? known[0].value}
            className="truncate type-label text-strong-foreground"
          >
            {says ?? known[0].value}
          </span>{" "}
          {says === undefined && others > 0 && (
            <span className="shrink-0 type-micro text-muted-foreground">
              +{formatCount(others)}
            </span>
          )}
        </span>{" "}
        {unknown > 0 && (
          <StatusWord kind="unknown" className="shrink-0 type-micro">
            {`${formatCount(unknown)} Unknown`}
          </StatusWord>
        )}
        <Icon
          name="chevron-down"
          className={cn(
            "size-3 shrink-0 text-muted-foreground transition-transform duration-200 ease-out motion-reduce:transition-none",
            open && "rotate-180"
          )}
        />
      </button>
      <Unfold open={open}>
        <ul
          id={id}
          aria-label={`Values of ${label}`}
          className="my-1 flex flex-col gap-1 rounded-md bg-band px-2.5 py-1.5"
        >
          {known.slice(0, LISTED).map(({ value, count }) => (
            <ValueLine key={value} count={count}>
              <span className="min-w-0 flex-1 type-label break-words text-strong-foreground">
                {value}
              </span>
            </ValueLine>
          ))}
          {rest.length > 0 && (
            <ValueLine count={rest.reduce((sum, r) => sum + r.count, 0)}>
              <span className="min-w-0 flex-1 type-label text-foreground">
                {rest.length === 1
                  ? "1 more value"
                  : `${formatCount(rest.length)} more values`}
              </span>
            </ValueLine>
          )}
          {unknown > 0 && (
            <ValueLine count={unknown}>
              <span className="min-w-0 flex-1">
                <StatusWord kind="unknown" />
              </span>
            </ValueLine>
          )}
        </ul>
      </Unfold>
    </div>
  )
}

function ValueLine({
  count,
  children,
}: {
  count: number
  children: React.ReactNode
}) {
  return (
    <li className="flex items-baseline gap-2">
      {children}{" "}
      <span className="shrink-0 type-micro text-muted-foreground">
        {countWords(count)}
      </span>
    </li>
  )
}
