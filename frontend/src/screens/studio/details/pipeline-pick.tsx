import { useState, type ReactElement } from "react"

import { Icon } from "@/components/icons/icon"
import { toastFailed } from "@/components/toast"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { pipelineLabel } from "@/data/derive"
import type { NetworkWords } from "@/data/network-words"
import {
  actionKey,
  messageWords,
  NOT_SAVED,
  WriteError,
  type Target,
} from "@/data/store/write"

import { toastSaved } from "../use-save-change"
import { useStudioData } from "../studio-data"
import { useWords } from "../words-context"

/** A failed save in a toast: nothing changed, and why. */
function toastNotSaved(error: unknown, w: NetworkWords) {
  if (error instanceof WriteError)
    toastFailed(messageWords(error, w), error.detail)
  else
    toastFailed(NOT_SAVED, error instanceof Error ? error.message : undefined)
}

/**
 * Puts sections in a pipeline, moves them, makes a new one of them or takes
 * them out, at once: one key made when the person picks, so a retry writes
 * once; then the toast with Undo, as every edit in place.
 */
export function usePlace(): (
  sectionIds: readonly string[],
  target: Target,
  said: string
) => Promise<void> {
  const { undoable } = useStudioData()
  const w = useWords()
  return async (sectionIds, target, said) => {
    const key = actionKey()
    try {
      const undo = await undoable({ kind: "place", sectionIds, target }, key)
      toastSaved(said, undo, w)
    } catch (error) {
      toastNotSaved(error, w)
    }
  }
}

/**
 * The picker a Pipeline row opens in Details (the same pattern as the
 * table's ChooseOrAdd, `13:1525`): a search over the network's pipelines,
 * "Not in a pipeline" at the top to take the sections out, the one they
 * are in ticked. For several sections, "New pipeline from these n" heads
 * it, named by what is typed in the search.
 */
export function PipelinePick({
  trigger,
  label,
  current,
  count,
  onPick,
}: {
  /** What opens it: the row's value. */
  trigger: ReactElement
  /** The search box's spoken name. */
  label: string
  /** The pipeline every section is in; null for none, or for several. */
  current: string | null
  /** How many sections it moves: more than one offers a new pipeline. */
  count: number
  onPick: (target: Target) => void
}) {
  const w = useWords()
  const { network } = useStudioData()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const typed = text.trim()
  const found = network.pipelines.filter((p) =>
    pipelineLabel(p).toLocaleLowerCase().includes(typed.toLocaleLowerCase())
  )
  const pick = (target: Target) => () => {
    onPick(target)
    setOpen(false)
    setText("")
  }
  const item =
    "flex h-6.5 w-full items-center gap-2 rounded-md px-1.5 text-left type-label text-strong-foreground outline-none hover:bg-hover focus-visible:bg-hover"
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setText("")
      }}
    >
      <PopoverTrigger render={trigger} />
      <PopoverContent
        aria-label={label}
        align="start"
        className="w-60 gap-1 rounded-xl p-1.5 shadow-float"
      >
        <input
          aria-label={label}
          placeholder={
            count > 1
              ? `Find a ${w.line}, or name a new one`
              : `Find a ${w.line}`
          }
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="h-control-xs rounded-lg bg-input px-2 type-label text-strong-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <ul
          aria-label="Choices"
          className="flex max-h-60 flex-col overflow-auto"
        >
          {count > 1 && (
            <li>
              <button
                type="button"
                className={item}
                onClick={pick(
                  typed ? { kind: "new", name: typed } : { kind: "new" }
                )}
              >
                <Icon name="plus" className="size-4" />
                <span className="min-w-0 flex-1 truncate">
                  {typed
                    ? `New ${w.line} “${typed}” from these ${count}`
                    : `New ${w.line} from these ${count}`}
                </span>
              </button>
            </li>
          )}
          {typed === "" && (
            <li className="border-b border-border-subtle pb-1">
              <button
                type="button"
                className={item}
                onClick={pick({ kind: "none" })}
              >
                <span className="min-w-0 flex-1 truncate">
                  Not in a {w.line}
                </span>
                {current === null && count === 1 && (
                  <Icon name="check" className="size-4 text-primary" />
                )}
              </button>
            </li>
          )}
          {found.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className={item}
                onClick={pick({ kind: "pipeline", pipelineId: p.id })}
              >
                <span className="min-w-0 flex-1 truncate">
                  {pipelineLabel(p)}
                </span>
                {p.id === current && (
                  <Icon name="check" className="size-4 text-primary" />
                )}
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
