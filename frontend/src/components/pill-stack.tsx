import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { fitRows } from "@/lib/fit-rows"
import { cn } from "@/lib/utils"

const ROWS = 2

export function PillStack({
  pills,
  className,
}: {
  pills: readonly { key: string; pill: ReactNode }[]
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(pills.length)
  const [open, setOpen] = useState(false)

  useLayoutEffect(() => {
    const line = box.current
    if (!line) return
    const measure = () => {
      const scale = line.getBoundingClientRect().width / line.offsetWidth || 1
      const width = (el: Element) => el.getBoundingClientRect().width / scale
      const more = line.querySelector("[data-count]")
      setFit(
        fitRows({
          widths: [...line.querySelectorAll("[data-pill]")].map(width),
          more: more ? width(more) : 0,
          room: line.offsetWidth,
          gap: parseFloat(getComputedStyle(line).columnGap) || 0,
          rows: ROWS,
        })
      )
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const watch = new ResizeObserver(measure)
    watch.observe(line)
    return () => watch.disconnect()
  }, [pills])

  const folds = fit < pills.length
  if (open && !folds) setOpen(false)
  const shown = open ? pills.length : fit

  return (
    <div
      ref={box}
      className={cn("relative flex w-full flex-wrap gap-1.5", className)}
    >
      {pills.map(({ key, pill }, i) => (
        <span
          key={key}
          data-pill
          className={cn(
            "flex max-w-full min-w-0",
            i >= shown && "invisible absolute top-0 left-0"
          )}
        >
          {pill}
        </span>
      ))}
      <span
        data-count={`+${pills.length} more`}
        aria-hidden
        className="invisible absolute top-0 left-0 border px-2.5 type-label-strong before:content-[attr(data-count)]"
      />
      {folds && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="h-control-xs shrink-0 rounded-full border bg-card px-2.5 type-label-strong whitespace-nowrap text-strong-foreground transition-colors duration-100 outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring"
        >
          {open ? "Show less" : `+${pills.length - fit} more`}
        </button>
      )}
    </div>
  )
}
