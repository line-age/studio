import { useMemo } from "react"

import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import {
  sectionMatches,
  type FilterRow,
  type ListedSection,
} from "@/data/derive"

import { useRegions } from "../left-panel-context"
import { useCriteria, useStudioData } from "../studio-data"
import { ALL_SECTIONS, useStudio } from "../studio-store"
import { useWords } from "../words-context"
import { FactMenu } from "./fact-menu"
import { FilterCard } from "./filter-card"
import {
  factNarrows,
  filterFacts,
  newRow,
  valueOptions,
  type FilterFact,
} from "./filter-facts"
import { FilterGroup } from "./filter-group"
import { FilterLine } from "./filter-row"
import { useShownSections } from "./use-shown-sections"

/*
 * The table's filter (Figma Table / filter open, `13:1405`), wired to the
 * store's rows: the left list's choice first, as a row a cross puts back on
 * All sections; then each row, applied once whole; then the group of rows
 * of which any one is enough. Asking the Agent puts words in its box and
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

  // Every section the left list chose, once each: what the rows narrow.
  const inSet = useMemo(() => {
    const seen = new Map<string, ListedSection>()
    for (const row of scoped)
      for (const section of row.sections) seen.set(section.id, section)
    return [...seen.values()]
  }, [scoped])
  const facts = useMemo(() => filterFacts(w), [w])
  const offered = useMemo(
    () => facts.filter((f) => factNarrows(f, inSet, criteria)),
    [facts, inSet, criteria]
  )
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
    facts.find((f) => f.key === r.fact) ?? {
      key: r.fact,
      label: r.fact,
      type: "text",
      plural: "values",
    }
  const change = (r: FilterRow, next: FilterRow) =>
    setRows(rows.map((o) => (o === r ? next : o)))
  const remove = (r: FilterRow) => setRows(rows.filter((o) => o !== r))
  const add = (fact: FilterFact, inAnyGroup = false) =>
    setRows([...rows, newRow(fact, inAnyGroup)])
  const factsFor = (r: FilterRow) =>
    offered.some((f) => f.key === r.fact) ? offered : [factOfRow(r), ...offered]

  const plain = rows.filter((r) => !r.inAnyGroup)
  const group = rows.filter((r) => r.inAnyGroup)
  const leftChoice = chosen.kind !== "all"
  const line = (r: FilterRow, lead: string) => (
    <FilterLine
      key={rows.indexOf(r)}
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
  const anyFilter = leftChoice || rows.length > 0

  return (
    <FilterCard
      shown={shown.length}
      total={total}
      onReset={
        anyFilter
          ? () => {
              choose(ALL_SECTIONS)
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
          <FactMenu
            facts={offered}
            onPick={(f) => add(f, true)}
            trigger={
              <Button variant="ghost" size="xs">
                <Icon name="rows" />
                Any of these
              </Button>
            }
          />
          <span className="flex-1" />
          <Button
            variant="ghost"
            size="xs"
            className="text-state-ai-foreground"
            onClick={() => {
              useStudio
                .getState()
                .askAgent([], { words: "Filter the table to " })
              show("agent")
            }}
          >
            <Icon name="ask" />
            Ask the Agent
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
      {plain.map((r, i) => line(r, i === 0 && !leftChoice ? "Where" : "And"))}
      {group.length > 0 && (
        <FilterGroup
          add={
            <FactMenu
              facts={offered}
              onPick={(f) => add(f, true)}
              trigger={
                <Button variant="ghost" size="xs">
                  <Icon name="plus" />
                  Add to the group
                </Button>
              }
            />
          }
        >
          {group.map((r, i) => line(r, i === 0 ? "" : "Or"))}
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
      <button
        type="button"
        aria-label={`Show all sections, not only ${value ?? fact}`}
        onClick={onRemove}
        className="flex size-5 shrink-0 items-center justify-center rounded-sm text-foreground hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Icon name="close" className="size-3" />
      </button>
    </div>
  )
}
