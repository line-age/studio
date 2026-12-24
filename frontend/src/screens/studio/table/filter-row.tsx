import { useId, type ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { rowState, type Comparison, type FilterRow } from "@/data/derive"
import { cn } from "@/lib/utils"

import { ComparisonMenu } from "./comparison-menu"
import { FactMenu } from "./fact-menu"
import {
  asKept,
  asTyped,
  comparisonWords,
  comparisonsFor,
  newRow,
  picksValues,
  rowNote,
  typesNumbers,
  type FilterFact,
  type ValueOption,
} from "./filter-facts"
import { FilterField } from "./filter-field"
import { ValueMenu } from "./value-menu"

const badgeOf = (fact: FilterFact) =>
  fact.type === "number" || fact.type === "year" ? "number" : "text"

/** A typed number, or nothing while the box is empty or not a number. */
const numberOf = (text: string): number | null => {
  if (text.trim() === "") return null
  const n = Number(text)
  return Number.isFinite(n) ? n : null
}

/**
 * One condition of the filter (Figma FilterRow, `13:810`): its lead
 * (Where, And, Or), the fact, the comparison and the values, then why it
 * does not apply yet and who made it, and a cross. A row applies once it is
 * whole; until then it asks nothing of a section.
 */
export function FilterLine({
  lead,
  row,
  fact,
  facts,
  values,
  labelOf,
  onChange,
  onRemove,
}: {
  /** "Where" first, then "And", or "Or" inside a group. */
  lead: string
  row: FilterRow
  /** The row's fact. */
  fact: FilterFact
  /** The facts its fact can change to. */
  facts: readonly FilterFact[]
  /** The values its fact holds, with counts, and how many hold none. */
  values: { options: readonly ValueOption[]; unknown: number }
  /** How a value reads: a pipeline's name for its id. */
  labelOf: (value: string) => string
  onChange: (row: FilterRow) => void
  onRemove: () => void
}) {
  const id = useId()
  const state = rowState(row)
  const note = rowNote(state)
  const setComparison = (comparison: Comparison) =>
    onChange({
      ...row,
      comparison,
      // Values are kept while the new comparison still picks among them.
      values:
        picksValues(comparison) && picksValues(row.comparison)
          ? row.values
          : [],
      low: typesNumbers(comparison) ? row.low : null,
      high: typesNumbers(comparison) ? row.high : null,
    })
  let value: ReactNode = null
  if (picksValues(row.comparison) || row.comparison === "unknown") {
    const chosen = row.values.map(labelOf).join(", ")
    value = (
      <ValueMenu
        trigger={
          <FilterField empty={row.comparison !== "unknown" && !chosen}>
            {row.comparison === "unknown"
              ? (fact.none ?? "Unknown")
              : chosen || "Choose"}
          </FilterField>
        }
        noun={fact.plural}
        options={values.options}
        unknown={values.unknown}
        none={fact.none}
        chosen={row.values}
        unknownChosen={row.comparison === "unknown"}
        onChange={(picked) =>
          onChange({
            ...row,
            comparison: picksValues(row.comparison) ? row.comparison : "any-of",
            values: picked,
          })
        }
        onUnknown={() =>
          row.comparison === "unknown"
            ? setComparison("any-of")
            : setComparison("unknown")
        }
      />
    )
  } else if (typesNumbers(row.comparison)) {
    // Figma's value box: white, bordered, red when the range cannot be
    // true; the unit after the number, as the cells write it.
    const shown = (value: number | string | null) =>
      typeof value === "number" ? asTyped(value, fact) : (value ?? "")
    const kept = (typed: number | null) =>
      typed === null ? null : asKept(typed, fact)
    const box = (end: "low" | "high", label: string) => {
      const unitId = `${id}-${end}-unit`
      return (
        <label
          className={cn(
            "inline-flex h-control-xs shrink-0 items-center gap-1 rounded-lg border bg-background px-2 focus-within:ring-3 focus-within:ring-ring/50",
            state === "cannot-be-true" ? "border-destructive" : "border-border"
          )}
        >
          <input
            type="number"
            aria-label={`${fact.label} ${label}`}
            aria-describedby={fact.unit ? unitId : undefined}
            placeholder="Type a number"
            value={shown(row[end])}
            onChange={(event) =>
              onChange({ ...row, [end]: kept(numberOf(event.target.value)) })
            }
            // As wide as what it holds: the prompt, or the number typed.
            className="field-sizing-content min-w-4 [appearance:textfield] bg-transparent type-label text-strong-foreground outline-none placeholder:text-muted-foreground [&::-webkit-inner-spin-button]:appearance-none"
          />
          {fact.unit && (
            <span id={unitId} className="type-label text-muted-foreground">
              {fact.unit}
            </span>
          )}
        </label>
      )
    }
    value = (
      <>
        {row.comparison !== "at-most" && box("low", "from")}
        {row.comparison === "between" && (
          <span className="type-label text-muted-foreground">and</span>
        )}
        {row.comparison !== "at-least" && box("high", "to")}
      </>
    )
  } else if (row.comparison === "contains") {
    value = (
      <input
        aria-label={`${fact.label} contains`}
        placeholder="Type words"
        value={row.values[0] ?? ""}
        onChange={(event) => onChange({ ...row, values: [event.target.value] })}
        className="h-control-xs w-36 rounded-lg bg-input px-2 type-label text-strong-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      />
    )
  }
  return (
    <div
      role="group"
      aria-label={`${fact.label} filter`}
      className="flex h-7 items-center gap-1.5"
    >
      <span className="w-11 shrink-0 type-label text-muted-foreground">
        {lead}
      </span>
      <FactMenu
        facts={facts}
        onPick={(picked) => onChange(newRow(picked, row.inAnyGroup))}
        trigger={<FilterField badge={badgeOf(fact)}>{fact.label}</FilterField>}
      />
      <ComparisonMenu
        groups={comparisonsFor(fact.type)}
        chosen={row.comparison}
        none={fact.none}
        onPick={setComparison}
        trigger={
          <FilterField>{comparisonWords(row.comparison, fact)}</FilterField>
        }
      />
      {value}
      {note && (
        <span
          className={cn(
            "truncate type-micro",
            state === "cannot-be-true"
              ? "text-destructive"
              : "text-muted-foreground"
          )}
        >
          {note}
        </span>
      )}
      <span className="flex-1" />
      {row.from === "agent" && (
        <span className="inline-flex shrink-0 items-center gap-1 type-micro text-state-ai-foreground">
          <Icon name="ask" className="size-3" />
          from the Agent
        </span>
      )}
      <button
        type="button"
        aria-label={`Remove the ${fact.label} filter`}
        onClick={onRemove}
        className="flex size-5 shrink-0 items-center justify-center rounded-sm text-foreground hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Icon name="close" className="size-3" />
      </button>
    </div>
  )
}
