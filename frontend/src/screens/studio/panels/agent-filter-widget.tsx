import { useShallow } from "zustand/react/shallow"

import type { ViewChange } from "@/data/agent/answer"
import { formatCount, lengthKm } from "@/data/derive"
import { wholeLength } from "@/data/length-unit"
import { keysOf } from "@/lib/records"

import { conditionsOf, sameRow, unknownLeftOut } from "../chat-conditions"
import { ALL_OFF, filterState, type FilterState } from "../filters"
import { useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import { filterFacts } from "../table/filter-facts"
import { leaves } from "../view-change"
import { ConditionsBlock } from "../widgets/blocks/conditions-block"
import { Widget } from "../widgets/widget"
import { useWords } from "../words-context"
import type { useChatFilters } from "./agent-filter-set"

/**
 * The filter the chat set, as a widget (Figma "2. Build a filter",
 * `121:246`): its conditions read as sentences, each removable; the
 * Unknown band with its switch; how many show of the network, and their
 * length. Every change goes to the screen's own filters, the ones the
 * Filters panel and the table's builder hold, through the chat's view, so
 * Undo puts back the view from before the answer. Every count is made here.
 */
export function AgentFilterWidget({
  change,
  filters,
  onUndo,
}: {
  change: ViewChange
  /** The rule's filters on this screen. */
  filters: ReturnType<typeof useChatFilters>
  /** Puts the view back as it was before the answer. */
  onUndo: () => void
}) {
  const state = useStudio(useShallow(filterState))
  const networkWords = useWords()
  const unit = useLengthUnit()
  const words = {
    ...filters.words,
    lengthUnit: unit,
    facts: filterFacts(networkWords, unit),
  }
  const { plan, sections, criteria, inSwitch } = filters
  const conditions = conditionsOf(plan.set, state, words)
  const shown = leaves(state, sections, criteria, inSwitch)
  const km = shown.reduce((sum, s) => sum + lengthKm(s), 0)
  // What the chat's conditions still on the screen leave with nothing else set.
  const mine: Partial<FilterState> = Object.assign(
    {},
    ...keysOf(plan.set).map((key) => ({ [key]: state[key] })),
    plan.set.rows && {
      rows: state.rows.filter((row) =>
        plan.set.rows?.some((r) => sameRow(r, row))
      ),
    }
  )
  const alone = leaves(
    { ...state, ...ALL_OFF, scope: "all", ...mine },
    sections,
    criteria
  ).length
  const unknown = unknownLeftOut(
    plan.set,
    state,
    sections,
    criteria,
    inSwitch,
    words
  )

  const apply = (show: Partial<FilterState>) =>
    useStudio.getState().applyChatView({ id: change.id, show })
  const openFilters = () => useStudio.getState().setFiltersOpen(true)
  const select = () =>
    useStudio.getState().applyChatView({
      id: change.id,
      select: shown.map((s) => s.id),
      rule: change.rule,
    })

  return (
    <Widget
      spec={{
        tool: "filter",
        title: "Filter",
        meta: {
          kind: "count",
          text: `${formatCount(shown.length)} of ${formatCount(sections.length)}`,
        },
        source: "From the records",
        undo: true,
        actions: [
          { id: "open", label: "Open in Filters" },
          ...(shown.length > 0
            ? [{ id: "select", label: `Select ${formatCount(shown.length)}` }]
            : []),
        ],
      }}
      onUndo={onUndo}
      onAction={(id) => (id === "open" ? openFilters() : select())}
    >
      <ConditionsBlock
        block={{
          kind: "conditions",
          conditions,
          shown: shown.length,
          of: sections.length,
          note: [
            `${wholeLength(km, unit)} as drawn`,
            shown.length === alone
              ? "all of these"
              : `your other filters narrow it: ${formatCount(alone)} match these alone`,
          ].join(" · "),
          unknown: unknown ? (unknown.kept ? "kept" : "left out") : null,
        }}
        unknownNote={unknown ?? undefined}
        onRemove={(i) => apply(conditions[i].remove)}
        onAdd={openFilters}
        onUnknown={(kept) => {
          if (!unknown) return
          apply({
            rows: state.rows.map((row) =>
              row === unknown.row ? { ...row, keepsUnknown: kept } : row
            ),
          })
        }}
      />
    </Widget>
  )
}
