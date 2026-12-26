import { useMemo } from "react"

import type { IconName } from "@/components/icons/icon"
import { PillStack } from "@/components/pill-stack"
import { ReferencePill } from "@/components/reference-pill"
import { pipelineLabel, plural, sectionLabel } from "@/data/derive"
import { useDetailLookup } from "@/data/detail-store"
import {
  refKey,
  refParts,
  type AgentRef,
  type QuestionItem,
} from "@/data/question"
import { askedAbout, wholePipeline, type Reference } from "@/data/reference"

import { useStudioData } from "../studio-data"
import { useStudio, type AgentAttachment } from "../studio-store"
import { useMapViewChip, useNameMapView } from "../use-map-view"
import { useWords } from "../words-context"

const ICON: Record<Reference["kind"], IconName> = {
  section: "section",
  sections: "layers",
  pipeline: "branch",
  claim: "label",
  source: "source",
  proposal: "ask",
}

const REF_KIND = {
  Claim: "claim",
  Source: "source",
  Proposal: "proposal",
} as const

function useReferences(
  items: readonly AgentAttachment[],
  refs: readonly AgentRef[]
): { attached: Reference[]; handed: Reference[] } {
  const w = useWords()
  const { network, summaryById, sectionById, everySection } = useStudioData()
  const details = useDetailLookup()
  const attached = items.flatMap((item): Reference[] => {
    const key = item.pipelineId
    if (item.sectionIds === "all") {
      const pipeline = network.pipelines.find((p) => p.id === key)
      return pipeline ? [wholePipeline(key, pipelineLabel(pipeline), w)] : []
    }
    const group = summaryById.get(key) ?? everySection.find((g) => g.id === key)
    const only =
      item.sectionIds.length === 1
        ? sectionById.get(item.sectionIds[0])
        : undefined
    if (only) return [{ key, kind: "section", name: sectionLabel(only) }]
    const count = item.sectionIds.length
    const counted = plural(count, "section")
    if (!group) return [{ key, kind: "sections", name: counted }]
    if (group.unassigned)
      return [{ key, kind: "sections", name: group.name, detail: counted }]
    const total = group.sections.length
    return [
      {
        key,
        kind: "pipeline",
        name: group.name,
        detail: `${count} of ${total}`,
        title: `${group.name} · ${count} of ${plural(total, "section")}`,
      },
    ]
  })
  const handed = refs.map((ref): Reference => {
    const { title: name, kind, of } = refParts(ref, network, details)
    return {
      key: refKey(ref),
      kind: REF_KIND[kind],
      name,
      detail: of,
      title: `${name} · ${kind} · ${of}`,
    }
  })
  return { attached, handed }
}

function pillOf(
  { key, kind, name, detail, title }: Reference,
  onRemove?: () => void
) {
  return {
    key,
    pill: (
      <ReferencePill
        icon={ICON[kind]}
        name={name}
        detail={detail}
        title={title}
        onRemove={onRemove}
      />
    ),
  }
}

export function PendingReferences() {
  useNameMapView()
  const mapView = useMapViewChip()
  const leaveOut = useStudio((s) => s.leaveOutMapView)
  const detach = useStudio((s) => s.detachFromAgent)
  const detachRef = useStudio((s) => s.detachRef)
  const { attached, handed } = useReferences(
    useStudio((s) => s.agentAttachments),
    useStudio((s) => s.agentRefs)
  )
  const pills = [
    ...(mapView
      ? [
          {
            key: "map-view",
            pill: (
              <ReferencePill
                quiet
                icon="pin"
                name={mapView.value}
                title={`${mapView.value} · the map view, ${mapView.note}`}
                onRemove={leaveOut}
                removeLabel={`Do not send the map view, ${mapView.value.toLowerCase()}`}
              />
            ),
          },
        ]
      : []),
    ...attached.map((r) => pillOf(r, () => detach(r.key))),
    ...handed.map((r) => pillOf(r, () => detachRef(r.key))),
  ]
  return pills.length > 0 ? <PillStack pills={pills} /> : null
}

function Sent({ references }: { references: readonly Reference[] }) {
  if (references.length === 0) return null
  return (
    <>
      <span className="sr-only">Attached: </span>
      <PillStack
        className="justify-end"
        pills={references.map((r) => pillOf(r))}
      />
    </>
  )
}

export function SentReferences({
  items,
  refs,
}: {
  items: readonly AgentAttachment[]
  refs: readonly AgentRef[]
}) {
  const { attached, handed } = useReferences(items, refs)
  return <Sent references={[...attached, ...handed]} />
}

export function AskedReferences({ about }: { about: readonly QuestionItem[] }) {
  const { network } = useStudioData()
  const words = useWords()
  const references = useMemo(
    () => askedAbout(about, network, words),
    [about, network, words]
  )
  return <Sent references={references} />
}
