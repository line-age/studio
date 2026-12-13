import type { ReactNode } from "react"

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
}) {
  const w = useWords()
  return (
    <div className="flex min-h-6 items-start gap-1.5">
      <span className="flex min-h-6 w-16 shrink-0 items-center type-label text-foreground">
        {w.Line}
      </span>
      <div className="flex min-h-6 min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-input px-1.75 py-1">
        <span className="flex min-w-0 items-center">{value}</span>
        <PipelinePick
          label={`${w.Line} of ${name}`}
          current={current}
          count={count}
          onPick={onPick}
          trigger={
            <button
              type="button"
              aria-label={`Change the ${w.line} of ${name}`}
              className="-my-1 -mr-1.75 flex min-h-6 flex-1 items-center justify-end rounded-lg py-1 pr-1.75 type-micro text-muted-foreground outline-none hover:text-link focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Change
            </button>
          }
        />
      </div>
    </div>
  )
}
