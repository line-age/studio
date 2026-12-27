import { FoundSet } from "@/components/found-set"
import type { ViewChange } from "@/data/agent/answer"
import { pipelineLabel } from "@/data/derive"
import type { NetworkWords } from "@/data/network-words"
import type { Network } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { chatViewStands, useStudio, type StudioState } from "../studio-store"
import { groupKeyOf } from "../table/group-keys"
import { groupNamed, type Said } from "../view-change"
import { useWords } from "../words-context"
import { useMadeOnArrival, useViewChange } from "./use-view-change"

/** A fact key as a person reads it: "first_seen" is "First seen". */
const factWords = (key: string) => {
  const words = key.replaceAll("_", " ")
  return words.charAt(0).toLocaleUpperCase() + words.slice(1)
}

type Look = Partial<Pick<StudioState, "chosen" | "group" | "hiddenPipelines">>

/**
 * What a choose, a group or a style asks of the screen, and the sentence a
 * person reads: never the Agent's. Null when it asks nothing Studio can do
 * (a pipeline the network does not hold), with the line saying why.
 */
function planLook(
  change: ViewChange,
  pipelines: Network["pipelines"],
  hidden: ReadonlySet<string>,
  /** The network's words. */
  w: NetworkWords
): { look: Look | null; line: string } {
  const line = w.line
  const found = (
    id: string | null | undefined,
    named: string | null | undefined
  ) => {
    const pipeline = groupNamed(pipelines, id, named)
    return pipeline
      ? { id: pipeline.id, name: pipeline.name ?? pipelineLabel(pipeline) }
      : null
  }
  if (change.choose) {
    const { kind, pipeline_id, named } = change.choose
    if (kind === "all")
      return {
        look: { chosen: { kind: "all" } },
        line: "Showing all sections.",
      }
    if (kind === "unplaced")
      return {
        look: { chosen: { kind: "unplaced" } },
        line: `Showing Unplaced: the sections in no ${line}.`,
      }
    const pipeline = found(pipeline_id, named)
    if (!pipeline)
      return { look: null, line: `I found no ${line} by that name.` }
    return {
      look: { chosen: { kind: "pipeline", id: pipeline.id } },
      line: `Showing ${pipeline.name}.`,
    }
  }
  if (change.group != null) {
    if (change.group === "none")
      return { look: { group: null }, line: "No grouping." }
    if (!groupKeyOf(change.group, w))
      return {
        look: null,
        line: `The table cannot group by ${factWords(change.group).toLocaleLowerCase()}.`,
      }
    return {
      look: { group: change.group },
      line: `Grouped by ${factWords(change.group)}.`,
    }
  }
  const style = change.style
  const pipeline = style ? found(style.pipeline_id, style.named) : null
  if (!style || !pipeline)
    return { look: null, line: `I found no ${line} by that name.` }
  const name = pipeline.name
  if (style.hidden != null) {
    const next = new Set(hidden)
    if (style.hidden) next.add(pipeline.id)
    else next.delete(pipeline.id)
    return {
      look: { hiddenPipelines: next },
      line: style.hidden ? `Hid ${name} on the map.` : `Showing ${name} again.`,
    }
  }
  // Colour and labels have no tokens or map layer yet: said, not made.
  return {
    look: null,
    line: `Studio cannot colour or label ${name} on the map yet.`,
  }
}

/**
 * Told to choose a set, group by a fact or style a pipeline (KTD9): made
 * once when the answer arrives, as one done line with Undo. Undo puts back
 * only what the line changed, and goes once the person changes it by hand.
 */
export function AgentViewSet({ change }: { change: ViewChange }) {
  const { network } = useStudioData()
  const w = useWords()
  const { made, recorded, fresh, undone, done, undo } = useViewChange(change)
  const mine = useStudio(
    (s) => s.chatView?.id === change.id && chatViewStands(s)
  )

  const make = () => {
    const { look, line } = planLook(
      change,
      network.pipelines,
      useStudio.getState().hiddenPipelines,
      w
    )
    if (look && !useStudio.getState().applyChatView({ id: change.id, look }))
      return
    const said: Said = { line }
    done(said)
  }
  useMadeOnArrival(change, fresh, recorded, make)

  if (undone) return <FoundSet line={made?.line} state="undone" />
  if (!made) return <FoundSet actions={[{ label: "Show it", onPress: make }]} />
  return (
    <FoundSet
      line={made.line}
      actions={mine ? [{ label: "Undo", onPress: () => undo(made) }] : []}
      state={mine ? "current" : "past"}
    />
  )
}
