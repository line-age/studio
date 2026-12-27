import { useMemo, useState } from "react"
import { useShallow } from "zustand/react/shallow"

import { Icon } from "@/components/icons/icon"
import { RemoveButton } from "@/components/remove-button"
import { Button } from "@/components/ui/button"
import { statusWords } from "@/data/evidence"
import {
  sectionMatches,
  type FilterRow,
  type ListedSection,
} from "@/data/derive"

import { filterState, filtersInForce } from "../filters"
import { useRegions } from "../left-panel-context"
import { useCriteria, useStudioData } from "../studio-data"
import { ALL_SECTIONS, useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import { useWords } from "../words-context"
import { FactMenu } from "./fact-menu"
import { FilterCard } from "./filter-card"
import {
  filterFacts,
  newRow,
  valueOptions,
  type FilterFact,
} from "./filter-facts"
import { FilterGroup } from "./filter-group"
import { FilterLine } from "./filter-row"
import { SetFilterLine } from "./set-filter-line"
import { useShownSections } from "./use-shown-sections"

/*
 * The table's filter (Figma Table / filter open, `13:1405`), wired to the
 * store's rows: the left list's choice first, as a row a cross puts back on
 * All sections; then each row, applied once whole; then the group of rows
 * of which any one is enough, when the Agent made one. Asking the Agent puts words in its box and
 * sends nothing.
 */
export function FilterBuilder() {
  const w = useWords()
  const { scoped, network } = useStudioData()
  const criteria = useCriteria()
  const { shown, total } = useShownSections()
  const rows = useStudio((s) => s.rows)
  const setRows = useStudio((s) => s.setRows)
  const chosen = useStudio((s) => s.chosen)
  const choose = useStudio((s) => s.choose)
  const { show } = useRegions()
  const state = useStudio(useShallow(filterState))
  const setScope = useStudio((s) => s.setScope)
  const takeOff = useStudio((s) => s.takeOff)

  // Every section the left list chose, once each: what the rows narrow.
  const inSet = useMemo(() => {
    const seen = new Map<string, ListedSection>()
    for (const row of scoped)
      for (const section of row.sections) seen.set(section.id, section)
    return [...seen.values()]
  }, [scoped])
  // Every fact a section has is offered, whatever the sections in view hold
  // (the owner, 2026-12-14): a filter is how a person asks, and one that
  // leaves every section, or none, says so in its count.
  const lengthUnit = useLengthUnit()
  const offered = useMemo(() => filterFacts(w, lengthUnit), [w, lengthUnit])
  const tracers = useMemo(() => {
    const names = new Map<string, string>()
    for (const s of inSet)
      if (s.tracedBy) names.set(s.tracedBy.id, s.tracedBy.name)
    return names
  }, [inSet])
  const labelOf = (fact: string) => (value: string) => {
    if (fact === "pipeline") {
      const line = network.pipelines.find((p) => p.id === value)
      return line ? (line.name ?? line.code) : value
    }
    if (fact === "status") return statusWords(value)
    if (fact === "traced_by") return tracers.get(value) ?? value
    return value
  }
  // A row's values counted among the sections every other row lets pass.
  const valuesFor = (r: FilterRow) => {
    // In a group any row is enough, so its other rows narrow nothing here.
    const others = {
      ...criteria,
      rows: criteria.rows.filter(
        (o) => o !== r && !(r.inAnyGroup && o.inAnyGroup)
      ),
    }
    const passing = inSet.filter((s) => sectionMatches(s, others))
    return valueOptions(r.fact, inSet, passing, criteria, labelOf(r.fact))
  }
  const factOfRow = (r: FilterRow): FilterFact =>
    offered.find((f) => f.key === r.fact) ?? {
      key: r.fact,
      label: r.fact,
      type: "text",
      plural: "values",
    }
  const change = (r: FilterRow, next: FilterRow) =>
    setRows(rows.map((o) => (o === r ? next : o)))
  const remove = (r: FilterRow) => setRows(rows.filter((o) => o !== r))
  const add = (fact: FilterFact) => setRows([...rows, newRow(fact)])
  const factsFor = (r: FilterRow) =>
    offered.some((f) => f.key === r.fact) ? offered : [factOfRow(r), ...offered]

  const plain = rows.filter((r) => !r.inAnyGroup)
  const group = rows.filter((r) => r.inAnyGroup)
  const leftChoice = chosen.kind !== "all"
  // Filters set outside the rows (by the chat, or a link): each shown as its
  // chip reads, so none narrows the table out of sight.
  const editions = new Map(network.editions.map((e) => [e.id, e.label]))
  const words = {
    editionLabel: (id: string) => editions.get(id) ?? id,
    tracerName: (id: string) => tracers.get(id) ?? id,
    pipelineName: labelOf("pipeline"),
    lengthUnit,
  }
  const set = [
    ...(state.scope === "all"
      ? []
      : [
          {
            key: "scope",
            ...(state.scope === "unplaced"
              ? {
                  label: "Unplaced",
                  hint: `Only sections in no ${w.line}.`,
                }
              : {
                  label: `In a ${w.line}`,
                  hint: `Only sections in a ${w.line}.`,
                }),
            off: () => setScope("all"),
          },
        ]),
    ...filtersInForce(state).map((filter) => ({
      key: filter.key,
      ...filter.chip(state, words),
      off: () => takeOff(filter.key),
    })),
  ]
  const line = (r: FilterRow, lead: string) => (
    <FilterLine
      key={rows.indexOf(r)}
      arrives={!there.has(rows.indexOf(r))}
      lead={lead}
      row={r}
      fact={factOfRow(r)}
      facts={factsFor(r)}
      values={valuesFor(r)}
      labelOf={labelOf(r.fact)}
      onChange={(next) => change(r, next)}
      onRemove={() => remove(r)}
    />
  )
  // The lines there when the filter opened: only one added after comes in.
  const [there] = useState<ReadonlySet<string | number>>(
    () => new Set([...rows.keys(), ...set.map((f) => f.key)])
  )
  const anyFilter = leftChoice || set.length > 0 || rows.length > 0

  return (
    <FilterCard
      shown={shown.length}
      total={total}
      onReset={
        anyFilter
          ? () => {
              if (!choose(ALL_SECTIONS)) return
              setScope("all")
              useStudio.getState().clearFilters()
            }
          : undefined
      }
      foot={
        <>
          <FactMenu
            facts={offered}
            onPick={(f) => add(f)}
            trigger={
              <Button variant="ghost" size="xs">
                <Icon name="plus" />
                Add filter
              </Button>
            }
          />
          {!state.needsDecisionOnly && (
            // The claims waiting for a person, one table row each (plan
            // 2026-12-18-001, R8a).
            <Button
              variant="ghost"
              size="xs"
              onClick={() => useStudio.setState({ needsDecisionOnly: true })}
            >
              <Icon name="check" />
              Waiting for review
            </Button>
          )}
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              useStudio
                .getState()
                .askAgent([], { words: "Filter the table to " })
              show("agent")
            }}
          >
            <Icon name="ask" />
            Ask
          </Button>
        </>
      }
    >
      {leftChoice && (
        <ChosenLine
          fact={chosen.kind === "unplaced" ? "Unplaced" : w.Line}
          value={
            chosen.kind === "pipeline" ? labelOf("pipeline")(chosen.id) : null
          }
          onRemove={() => choose(ALL_SECTIONS)}
        />
      )}
      {set.map((f, i) => (
        <SetFilterLine
          key={f.key}
          arrives={!there.has(f.key)}
          lead={i === 0 && !leftChoice ? "Where" : "And"}
          label={f.label}
          hint={f.hint}
          onRemove={f.off}
        />
      ))}
      {plain.map((r, i) =>
        line(r, i === 0 && !leftChoice && set.length === 0 ? "Where" : "And")
      )}
      {group.length > 0 && (
        // Only the Agent makes one (its filter's `any_group`); a person
        // has "is any of" within a fact, and no button for a group across
        // facts (the owner, 2026-12-13). Shown so its filter reads true.
        <FilterGroup>
          {group.map((r, i) => line(r, i === 0 ? "And" : "Or"))}
        </FilterGroup>
      )}
    </FilterCard>
  )
}

/**
 * The left list's choice as the first row: it is not edited here, only
 * taken off, which puts the list back on All sections.
 */
function ChosenLine({
  fact,
  value,
  onRemove,
}: {
  fact: string
  /** The pipeline chosen; none for Unplaced, which is its own fact. */
  value: string | null
  onRemove: () => void
}) {
  return (
    <div
      role="group"
      aria-label="From the left list"
      className="flex h-7 items-center gap-1.5"
    >
      <span className="w-11 shrink-0 type-label text-muted-foreground">
        Where
      </span>
      <span className="inline-flex h-control-xs items-center rounded-lg bg-input px-2 type-label text-strong-foreground">
        {fact}
      </span>
      {value !== null && (
        <>
          <span className="type-label text-muted-foreground">is</span>
          <span className="inline-flex h-control-xs max-w-56 items-center truncate rounded-lg bg-input px-2 type-label text-strong-foreground">
            {value}
          </span>
        </>
      )}
      <span className="flex-1" />
      <span className="type-micro text-muted-foreground">
        from the left list
      </span>
      <RemoveButton
        label={`Show all sections, not only ${value ?? fact}`}
        size="md"
        onClick={onRemove}
      />
    </div>
  )
}
