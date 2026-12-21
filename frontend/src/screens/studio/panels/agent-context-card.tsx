import { plural } from "@/data/derive"

import { useQuestionSectionCount } from "../add-to-agent"
import { useStudio } from "../studio-store"
import { useMapViewChip } from "../use-map-view"
import { ContextBlock } from "../widgets/blocks/context-block"
import { Widget } from "../widgets/widget"

/**
 * What goes with the next question, as one card above the message box
 * (Figma `122:291`, "Context for this chat"): the sections on it and where
 * the map is, each taken off with its ×; Pick on the map adds sections by
 * clicking them; Clear takes everything off. The same as the chips above the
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
  const sections = useQuestionSectionCount()
  const mapView = useMapViewChip()
  if (attachments.length === 0 && refs.length === 0 && !picking) return null

  const groups = attachments.length
  const things = [
    ...(sections > 0 || refs.length > 0
      ? [
          {
            id: "selection",
            kind: "selection" as const,
            label: "Selection",
            value:
              sections > 0
                ? plural(sections, "section")
                : plural(refs.length, "thing"),
            note: [
              groups > 1 ? `in ${groups} groups` : null,
              sections > 0 && refs.length > 0
                ? `and ${plural(refs.length, "thing")} more`
                : null,
            ]
              .filter(Boolean)
              .join(", "),
          },
        ]
      : []),
    ...(mapView
      ? [{ id: "view", kind: "view" as const, label: "Map view", ...mapView }]
      : []),
  ]
  return (
    <Widget
      spec={{
        tool: "map",
        title: "Context for this chat",
        meta: { kind: "count", text: plural(things.length, "thing") },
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
