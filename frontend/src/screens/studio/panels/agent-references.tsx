import { useMemo } from "react"

import type { IconName } from "@/components/icons/icon"
import { PillStack } from "@/components/pill-stack"
import { ReferencePill } from "@/components/reference-pill"
import { pipelineLabel, plural, sectionLabel } from "@/data/derive"
import { useDetailLookup } from "@/data/detail-store"
import { refKey, refParts, type AgentRef, type Question } from "@/data/question"
import { askedAbout, wholePipeline, type Reference } from "@/data/reference"

import { useStudioData } from "../studio-data"
import type { AgentAttachment } from "../studio-store"
import { useWords } from "../words-context"

export const REFERENCE_ICON: Record<Reference["kind"], IconName> = {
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

export function useReferences(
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

function pillOf({ key, kind, name, detail, title }: Reference) {
  return {
    key,
    pill: (
      <ReferencePill
        icon={REFERENCE_ICON[kind]}
        name={name}
        detail={detail}
        title={title}
      />
    ),
  }
}

function Sent({ references }: { references: readonly Reference[] }) {
  if (references.length === 0) return null
  return (
    <>
      <span className="sr-only">Attached: </span>
      <PillStack className="justify-end" pills={references.map(pillOf)} />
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

export function AskedReferences({ question }: { question: Question }) {
  const { about, tags } = question
  const { network } = useStudioData()
  const words = useWords()
  const references = useMemo(() => {
    const inWords = new Set(tags?.flatMap((tag) => tag.ids))
    return askedAbout(
      about.filter((item) => item.id === null || !inWords.has(item.id)),
      network,
      words
    )
  }, [about, tags, network, words])
  return <Sent references={references} />
}
