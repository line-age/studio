import { useState, type ReactElement } from "react"

import { Icon } from "@/components/icons/icon"
import { EmptyState } from "@/components/empty-state"
import { PickItem } from "@/components/pick-item"
import { SearchBox } from "@/components/search-box"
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
import { onPickKeys } from "@/lib/pick-keys"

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
      const { undo } = await undoable(
        { kind: "place", sectionIds, target },
        key
      )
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
 * it, which asks for its facts first (`new-pipeline.tsx`), its name what is
 * typed in the search.
 */
export function PipelinePick({
  trigger,
  label,
  current,
  count,
  onPick,
  onNew,
}: {
  /** What opens it: the row's value. */
  trigger: ReactElement
  /** The search box's spoken name. */
  label: string
  /** The pipeline every section is in; null for none, or for several. */
  current: string | null
  /** How many sections it moves. */
  count: number
  onPick: (target: Target) => void
  /** Starts a new pipeline of them, by the name typed; without it none is offered. */
  onNew?: (name: string) => void
}) {
  const w = useWords()
  const { network } = useStudioData()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const typed = text.trim()
  const found = network.pipelines.filter((p) =>
    pipelineLabel(p).toLocaleLowerCase().includes(typed.toLocaleLowerCase())
  )
  const close = () => {
    setOpen(false)
    setText("")
  }
  const pick = (target: Target) => () => {
    onPick(target)
    close()
  }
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
        onKeyDown={onPickKeys}
        align="start"
        className="w-60 gap-1 p-1.5"
      >
        <SearchBox
          aria-label={label}
          placeholder={
            onNew ? `Find a ${w.line}, or name a new one` : `Find a ${w.line}`
          }
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <ul
          aria-label="Choices"
          className="flex max-h-60 flex-col overflow-auto"
        >
          {onNew && (
            <li>
              <PickItem
                lead={<Icon name="plus" />}
                onClick={() => {
                  onNew(typed)
                  close()
                }}
              >
                {typed
                  ? `New ${w.line} “${typed}” from these ${count}`
                  : `New ${w.line} from these ${count}`}
              </PickItem>
            </li>
          )}
          {typed === "" && (
            <li className="border-b border-border-subtle pb-1">
              <PickItem
                chosen={current === null && count === 1}
                onClick={pick({ kind: "none" })}
              >
                Not in a {w.line}
              </PickItem>
            </li>
          )}
          {found.map((p) => (
            <li key={p.id}>
              <PickItem
                chosen={p.id === current}
                onClick={pick({ kind: "pipeline", pipelineId: p.id })}
              >
                {pipelineLabel(p)}
              </PickItem>
            </li>
          ))}
          {found.length === 0 && !onNew && typed !== "" && (
            <li>
              <EmptyState
                kind="no-matches"
                query={typed}
                className="px-1.75 py-1 type-label"
              />
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
