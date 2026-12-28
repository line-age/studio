import type { ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import type { Target } from "@/data/store/write"

import { useWords } from "../words-context"
import { PipelinePick } from "./pipeline-pick"

/**
 * The Pipeline row of a section's Details, or of several sections': which
 * pipeline they are in (a link that opens it), "In no pipeline", or the
 * pipeline proposed for them (purple, decided in the Agent). The rest of
 * the field opens the picker, as a fact's field opens its claims: choosing
 * moves the sections at once.
 */
export function PipelineFactRow({
  value,
  current,
  count,
  name,
  onPick,
  onNew,
}: {
  /** What the field says: the pipeline as a link, a proposal, or none. */
  value: ReactNode
  /** The pipeline they are all in, ticked in the picker; null for none or several. */
  current: string | null
  /** How many sections it moves. */
  count: number
  /** The section's name, or "3 sections", for the picker's spoken name. */
  name: string
  onPick: (target: Target) => void
  /** Starts a new pipeline of the sections; given for several. */
  onNew?: (name: string) => void
}) {
  const w = useWords()
  return (
    <div className="flex min-h-control-xs items-start gap-1.5">
      <span className="flex min-h-control-xs w-18 shrink-0 items-center type-label text-foreground">
        {w.Line}
      </span>
      <div className="flex min-h-control-xs min-w-0 flex-1 items-center gap-1.5 rounded-md border border-transparent bg-input px-2 py-0.75 transition-colors duration-100 hover:border-border">
        <span className="flex min-w-0 items-center">{value}</span>
        <PipelinePick
          label={`${w.Line} of ${name}`}
          current={current}
          count={count}
          onPick={onPick}
          onNew={onNew}
          trigger={
            <button
              type="button"
              aria-label={`Change the ${w.line} of ${name}`}
              className="-my-0.75 -mr-2 flex min-h-5.5 flex-1 items-center justify-end rounded-md py-0.75 pr-2 text-muted-foreground outline-none hover:text-strong-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon name="chevron-down" className="size-3.5" />
            </button>
          }
        />
      </div>
    </div>
  )
}
