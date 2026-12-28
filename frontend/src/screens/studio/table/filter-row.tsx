import { useId, type ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { RemoveButton } from "@/components/remove-button"
import { rowState, type Comparison, type FilterRow } from "@/data/derive"
import { fieldGroupBox } from "@/components/ui/field-box"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

import { ComparisonMenu } from "./comparison-menu"
import { DayBox } from "./day-box"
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
import { LINE_ARRIVES } from "./line-arrives"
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
 * One condition of the filter: its lead
 * (Where, And, Or), the fact, the comparison and the values, then why it
 * does not apply yet and who made it, and a cross. A row applies once it is
 * whole; until then it asks nothing of a section.
 */
export function FilterLine({
  lead,
  arrives = false,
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
  /** Added while the filter is open: it comes in, where the others stand. */
  arrives?: boolean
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
    // The same box as every field (`fieldGroupBox`), red when the range cannot be
    // true; the unit after the number, as the cells write it.
    const shown = (value: number | string | null) =>
      typeof value === "number" ? asTyped(value, fact) : (value ?? "")
    const kept = (typed: number | null) =>
      typed === null ? null : asKept(typed, fact)
    const box = (end: "low" | "high", label: string) => {
      if (fact.type === "date")
        return (
          <DayBox
            label={`${fact.label} ${label}`}
            value={typeof row[end] === "string" ? row[end] : null}
            invalid={state === "cannot-be-true"}
            onChange={(day) => onChange({ ...row, [end]: day })}
          />
        )
      const unitId = `${id}-${end}-unit`
      return (
        <label
          className={cn(
            fieldGroupBox,
            "inline-flex h-control-xs shrink-0 items-center gap-1 px-2"
          )}
        >
          <input
            type="number"
            aria-invalid={state === "cannot-be-true" || undefined}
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
      <Input
        aria-label={`${fact.label} contains`}
        placeholder="Type words"
        value={row.values[0] ?? ""}
        onChange={(event) => onChange({ ...row, values: [event.target.value] })}
        className="w-36"
      />
    )
  }
  return (
    <div
      role="group"
      aria-label={`${fact.label} filter`}
      className={cn("flex h-7 items-center gap-1.5", arrives && LINE_ARRIVES)}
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
        type={fact.type}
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
      <RemoveButton
        label={`Remove the ${fact.label} filter`}
        size="md"
        onClick={onRemove}
      />
    </div>
  )
}
