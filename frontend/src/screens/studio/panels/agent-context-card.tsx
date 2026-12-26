import { isPlaced, pipelineLabel, plural, sectionLabel } from "@/data/derive"
import { useDetailLookup } from "@/data/detail-store"
import { refWords } from "@/data/question"

import { useQuestionSectionCount } from "../add-to-agent"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useMapViewChip } from "../use-map-view"
import { useWords } from "../words-context"
import { ContextBlock } from "../widgets/blocks/context-block"
import { Widget } from "../widgets/widget"

/**
 * What goes with the next question, as one card above the message box
 * (Figma `122:291`, "Context for this chat"): the sections on it, by name and
 * state, or where the map is while there are none, each taken off with its ×;
 * Pick on the map adds sections by clicking them; Clear takes everything off.
 * The same as the pills above the
 * question: one taken off here is gone there too. Shown while the question
 * carries a section, or while sections are being picked.
 */
export function AgentContextCard() {
  const attachments = useStudio((s) => s.agentAttachments)
  const refs = useStudio((s) => s.agentRefs)
  const picking = useStudio((s) => s.agentPicking)
  const setPicking = useStudio((s) => s.setAgentPicking)
  const leaveOutMapView = useStudio((s) => s.leaveOutMapView)
  const detachAll = useStudio((s) => s.detachAllFromAgent)
  const clear = useStudio((s) => s.clearAgentContext)
  const on = useOnQuestion()
  const mapView = useMapViewChip()
  if (attachments.length === 0 && refs.length === 0 && !picking) return null

  const things = [
    ...(on ? [{ id: "selection", kind: "selection" as const, ...on }] : []),
    ...(mapView
      ? [{ id: "view", kind: "view" as const, label: "Map view", ...mapView }]
      : []),
  ]
  return (
    <Widget
      spec={{
        tool: "map",
        title: "Context for this chat",
        meta: null,
        source: "Sent with your next question",
        undo: false,
        actions: [{ id: "clear", label: "Clear" }],
      }}
      onAction={clear}
    >
      <ContextBlock
        block={{ kind: "context", things }}
        onRemove={(id) => (id === "view" ? leaveOutMapView() : detachAll())}
        onPick={picking ? undefined : () => setPicking(true)}
      />
    </Widget>
  )
}

const NAMED = 3

function listed(names: readonly string[]): string {
  const left = names.length - NAMED
  return [
    ...names.slice(0, NAMED),
    ...(left > 0 ? [`and ${left} more`] : []),
  ].join(", ")
}

function useOnQuestion(): {
  label: string
  value: string
  note: string
} | null {
  const attachments = useStudio((s) => s.agentAttachments)
  const refs = useStudio((s) => s.agentRefs)
  const count = useQuestionSectionCount()
  const { network, sectionById, statesOf } = useStudioData()
  const w = useWords()
  const details = useDetailLookup()

  const pipelineOf = (id: string | null | undefined) => {
    const found = network.pipelines.find((p) => p.id === id)
    return found ? pipelineLabel(found) : null
  }
  const things = refs.map((ref) => refWords(ref, network, details))
  const besides = things.map((t) => t.title)
  if (count === 0) {
    if (things.length === 0) return null
    return things.length === 1
      ? { label: "Asking about", value: things[0].title, note: things[0].meta }
      : {
          label: "Asking about",
          value: plural(things.length, "thing"),
          note: listed(besides),
        }
  }

  const [first] = attachments
  const states = [
    ...new Set(
      attachments
        .flatMap((a) =>
          a.sectionIds === "all"
            ? network.sections
                .filter((s) => s.pipelineId === a.pipelineId)
                .map((s) => s.id)
            : a.sectionIds
        )
        .flatMap((id) => statesOf.get(id) ?? [])
    ),
  ]
  const noted = (words: readonly string[]) =>
    [listed(words), listed(states)].filter(Boolean).join(" · ")
  const line = pipelineOf(first.pipelineId)
  if (attachments.length === 1 && first.sectionIds === "all" && line)
    return {
      label: w.line.charAt(0).toUpperCase() + w.line.slice(1),
      value: line,
      note: noted([plural(count, "section"), ...besides]),
    }

  const names = attachments.flatMap((a) =>
    a.sectionIds === "all"
      ? [pipelineOf(a.pipelineId) ?? a.pipelineId]
      : a.sectionIds.map((id) => {
          const section = sectionById.get(id)
          return section ? sectionLabel(section) : id
        })
  )
  if (count === 1 && names.length === 1) {
    const only =
      first.sectionIds === "all"
        ? undefined
        : sectionById.get(first.sectionIds[0])
    return {
      label: "Section",
      value: names[0],
      note: noted([
        ...(line && only && isPlaced(only) ? [`in ${line}`] : []),
        ...besides,
      ]),
    }
  }
  return {
    label: "Selection",
    value: plural(count, "section"),
    note: noted([...names, ...besides]),
  }
}
