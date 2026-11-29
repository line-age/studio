import { Icon } from "@/components/icons/icon"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/**
 * The warning icon after a value: check this (Figma section 30). Drawn in the
 * text colour, never cut. Pointing at it says why in one sentence; the icon
 * carries the same sentence as its spoken label, and the fact window says it
 * too, so nothing depends on pointing.
 */
export function WarningMark({
  why,
}: {
  /** The one sentence: "Sources disagree: …", "Differs from the pipeline, …". */
  why: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span role="img" aria-label={why} className="flex shrink-0" />}
      >
        <Icon name="warning" className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-60">
        {why}
      </TooltipContent>
    </Tooltip>
  )
}
