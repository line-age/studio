import { useMemo } from "react"

import { ContextCard, type ContextRow } from "@/components/context-card"
import { plural } from "@/data/derive"
import type { AgentAttachment } from "@/data/question"
import { useShallow } from "zustand/react/shallow"

import { filterState } from "../filters"
import { filtersSaid, SEARCH } from "../looking"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { factLabelIn } from "../table/filter-facts"
import { useLengthUnit } from "../units/length-unit-store"
import { useMapViewChip, useNameMapView } from "../use-map-view"
import { useWords } from "../words-context"
import { REFERENCE_ICON, useReferences } from "./agent-references"

const listed = (names: readonly string[], most: number) =>
  [
    ...names.slice(0, most),
    ...(names.length > most ? [`and ${names.length - most} more`] : []),
  ].join(", ")

export function AgentContextCard({ tagged = false }: { tagged?: boolean }) {
  useNameMapView()
  const picking = useStudio((s) => s.agentPicking)
  const setPicking = useStudio((s) => s.setAgentPicking)
  const leaveOutMapView = useStudio((s) => s.leaveOutMapView)
  const leaveOutFilter = useStudio((s) => s.leaveOutFilter)
  const detach = useStudio((s) => s.detachFromAgent)
  const detachRef = useStudio((s) => s.detachRef)
  const attachSelection = useStudio((s) => s.attachSelection)
  const clear = useStudio((s) => s.clearAgentContext)
  const leftOut = useStudio((s) => s.filtersLeftOut)
  const selection = useSelectionRow()
  const attached = useStudio((s) => s.agentAttachments)
  const refs = useStudio((s) => s.agentRefs)
  const byHand = useReferences(useBesideTheSelection(attached), refs)
  const mapView = useMapViewChip()
  const filters = useFiltersOnScreen().filter((f) => !leftOut.has(f.key))

  const rows: (ContextRow & { takeOff: () => void })[] = [
    ...(selection
      ? [{ ...selection, takeOff: () => attachSelection([]) }]
      : []),
    ...byHand.attached.map((r) => ({
      id: `attached:${r.key}`,
      icon: REFERENCE_ICON[r.kind],
      label: "Attached",
      value: r.name,
      note: r.detail,
      title: r.title,
      takeOff: () => detach(r.key),
    })),
    ...byHand.handed.map((r) => ({
      id: `handed:${r.key}`,
      icon: REFERENCE_ICON[r.kind],
      label: "Asking about",
      value: r.name,
      note: r.detail,
      title: r.title,
      takeOff: () => detachRef(r.key),
    })),
    ...(mapView && !tagged
      ? [
          {
            id: "view",
            icon: "pin" as const,
            label: "Map view",
            ...mapView,
            takeOff: leaveOutMapView,
          },
        ]
      : []),
    ...filters.map((filter) => ({
      id: `filter:${filter.key}`,
      icon: "filter" as const,
      label: "Filter",
      value: filter.label,
      title: filter.label,
      takeOff: () => leaveOutFilter(filter.key),
    })),
  ]
  if (rows.length === 0 && !picking) return null
  return (
    <ContextCard
      rows={rows}
      onRemove={(id) => rows.find((row) => row.id === id)?.takeOff()}
      onClear={() => clear([...leftOut, ...filters.map((f) => f.key)])}
      onPick={picking ? undefined : () => setPicking(true)}
    />
  )
}

function useSelectionRow(): ContextRow | null {
  const selection = useStudio((s) => s.agentSelection)
  const { network, statesOf } = useStudioData()
  const { attached } = useReferences(selection, [])
  if (attached.length === 0) return null
  const ids = sectionIdsOf(selection, network.sections)
  const states = [...new Set(ids.flatMap((id) => statesOf.get(id) ?? []))]
  const [only] = attached
  const whole = attached.length === 1 && ids.length !== 1 && only
  return {
    id: "selection",
    icon: "tool-select",
    label: "Selection",
    value:
      ids.length === 1 && attached.length === 1
        ? only.name
        : plural(ids.length, "section"),
    note: [whole ? only.name : null, listed(states, 2)]
      .filter(Boolean)
      .join(" · "),
    title: [
      listed(
        attached.map(
          (r) => r.title ?? [r.name, r.detail].filter(Boolean).join(" · ")
        ),
        12
      ),
      states.join(", "),
    ]
      .filter(Boolean)
      .join(" · "),
  }
}

function useBesideTheSelection(
  attached: readonly AgentAttachment[]
): AgentAttachment[] {
  const selection = useStudio((s) => s.agentSelection)
  const { network } = useStudioData()
  const selected = new Set(sectionIdsOf(selection, network.sections))
  return attached.filter((item) =>
    sectionIdsOf([item], network.sections).some((id) => !selected.has(id))
  )
}

const sectionIdsOf = (
  items: readonly AgentAttachment[],
  sections: readonly { id: string; pipelineId: string | null }[]
) =>
  items.flatMap((item) =>
    item.sectionIds === "all"
      ? sections
          .filter((s) => s.pipelineId === item.pipelineId)
          .map((s) => s.id)
      : item.sectionIds
  )

function useFiltersOnScreen(): { key: string; label: string }[] {
  const { network } = useStudioData()
  const state = useStudio(useShallow(filterState))
  const query = useStudio((s) => s.query.trim())
  const w = useWords()
  const lengthUnit = useLengthUnit()
  return useMemo(() => {
    const editions = new Map(network.editions.map((e) => [e.id, e.label]))
    const pipelines = new Map(
      network.pipelines.map((p) => [p.id, p.name ?? p.code])
    )
    const tracers = new Map(
      network.sections.flatMap(({ tracedBy }) =>
        tracedBy ? [[tracedBy.id, tracedBy.name] as const] : []
      )
    )
    return [
      ...filtersSaid(state, {
        editionLabel: (id) => editions.get(id) ?? id,
        tracerName: (id) => tracers.get(id) ?? id,
        pipelineName: (id) => pipelines.get(id) ?? id,
        factLabel: factLabelIn(w),
        lengthUnit,
      }),
      ...(query ? [{ key: SEARCH, label: `Search “${query}”` }] : []),
    ]
  }, [state, query, network, w, lengthUnit])
}
