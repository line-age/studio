import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"

import type { CardFact } from "./card-facts"
import { CardField } from "./card-field"

/**
 * The card a click on a section opens at the top right of the map (Figma
 * SectionCard, `6:204`): its name, Dock and Close, then each fact as a label
 * over its value. Dock moves it into the right panel's Details; Close shuts
 * it, and a map tile brings it back. Nothing in it edits.
 */
export function SectionCard({
  title,
  facts,
  onDock,
  onClose,
  onOpenPipeline,
}: {
  /** The section's name, or its code when no source names it. */
  title: string
  facts: readonly CardFact[]
  /** Shows the section in the right panel and closes the card. */
  onDock: () => void
  onClose: () => void
  /** The Pipeline field's link: that pipeline's Details. */
  onOpenPipeline?: (pipelineId: string) => void
}) {
  return (
    <section
      aria-label={`Section ${title}`}
      className="flex w-card flex-col gap-1.75 rounded-xl border border-border-subtle bg-background px-3 py-2.5 shadow-float"
    >
      <div className="flex items-center gap-1.5">
        <h2 className="min-w-0 flex-1 truncate type-title text-strong-foreground">
          {title}
        </h2>
        <IconButton
          label="Dock in the right panel"
          onClick={onDock}
          className="size-5 text-strong-foreground"
        >
          <Icon name="dock" />
        </IconButton>
        <IconButton
          label="Close"
          onClick={onClose}
          className="size-5 text-strong-foreground"
        >
          <Icon name="close" />
        </IconButton>
      </div>
      <dl className="flex flex-col gap-1.75">
        {facts.map((fact) => {
          const { pipelineId } = fact
          return (
            <CardField
              key={fact.label}
              label={fact.label}
              value={fact.value}
              onOpen={
                pipelineId && onOpenPipeline
                  ? () => onOpenPipeline(pipelineId)
                  : undefined
              }
            />
          )
        })}
      </dl>
    </section>
  )
}
