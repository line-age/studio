import type { SeriesColour, WidgetBlock } from "@/data/agent/widget-spec"

import { AreaBlock } from "./blocks/area-block"
import { BarsBlock } from "./blocks/bars-block"
import { ConditionsBlock } from "./blocks/conditions-block"
import { ContextBlock } from "./blocks/context-block"
import { DonutBlock } from "./blocks/donut-block"
import { FactsBlock } from "./blocks/facts-block"
import { LegendBlock } from "./blocks/legend-block"
import { QuotesBlock } from "./blocks/quotes-block"
import { SetColourBlock } from "./blocks/set-colour-block"
import { StepsBlock } from "./blocks/steps-block"
import { TableBlock } from "./blocks/table-block"
import { TickListBlock } from "./blocks/tick-list-block"
import { TimelineBlock } from "./blocks/timeline-block"
import { chartAsTable } from "./chart-as-table"

/** What a person can do inside a widget's blocks; each is optional. */
export type BlockHandlers = {
  onRemoveCondition?: (index: number) => void
  onAddCondition?: () => void
  onUnknown?: (kept: boolean) => void
  onShowAll?: () => void
  onTick?: (id: string, ticked: boolean) => void
  onRemoveTerm?: (term: string) => void
  onRemoveContext?: (id: string) => void
  onPick?: () => void
  onColour?: (colour: SeriesColour) => void
  onFade?: (fade: boolean) => void
  /** A bar or a part of a chart clicked, by its label: selects those sections. */
  onPickGroup?: (label: string) => void
}

/**
 * A widget's blocks, top to bottom, each drawn by its kind (Figma
 * `115:1700`). A tool names the blocks; it never draws them.
 */
export function WidgetBlocks({
  blocks,
  asTable = false,
  arrive = false,
  ...on
}: {
  blocks: WidgetBlock[]
  /** Charts drawn as the table of their numbers (the head's Chart | Table). */
  asTable?: boolean
  /** First shown in this visit: rows follow in and bars grow (`Widget`'s `arrive`). */
  arrive?: boolean
} & BlockHandlers) {
  return blocks.map((block, i) => {
    switch (block.kind) {
      case "conditions":
        return (
          <ConditionsBlock
            key={i}
            block={block}
            onRemove={on.onRemoveCondition}
            onAdd={on.onAddCondition}
            onUnknown={on.onUnknown}
          />
        )
      case "facts":
        return <FactsBlock key={i} block={block} />
      case "table":
        return <TableBlock key={i} block={block} onShowAll={on.onShowAll} />
      case "ticks":
        return <TickListBlock key={i} block={block} onTick={on.onTick} />
      case "timeline":
        return <TimelineBlock key={i} block={block} />
      case "steps":
        return <StepsBlock key={i} block={block} />
      case "legend":
        return <LegendBlock key={i} block={block} />
      case "quotes":
        return (
          <QuotesBlock key={i} block={block} onRemoveTerm={on.onRemoveTerm} />
        )
      case "context":
        return (
          <ContextBlock
            key={i}
            block={block}
            onRemove={on.onRemoveContext}
            onPick={on.onPick}
          />
        )
      case "set-colour":
        return (
          <SetColourBlock
            key={i}
            block={block}
            onColour={on.onColour}
            onFade={on.onFade}
          />
        )
      case "bars":
      case "area":
      case "donut":
        if (asTable) {
          return (
            <TableBlock
              key={i}
              block={chartAsTable(block)}
              onShowAll={on.onShowAll}
            />
          )
        }
        return block.kind === "bars" ? (
          <BarsBlock
            key={i}
            block={block}
            arrive={arrive}
            onPick={on.onPickGroup}
          />
        ) : block.kind === "area" ? (
          <AreaBlock key={i} block={block} />
        ) : (
          <DonutBlock key={i} block={block} onPick={on.onPickGroup} />
        )
    }
  })
}
