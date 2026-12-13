import { Icon, type IconName } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { cn } from "@/lib/utils"

/** The tiles the redesign draws (Figma MapTile, `14:1505`). */
type MapTool = "search a place" | "measure" | "reopen the card"

const TILE: Record<MapTool, { icon: IconName; label: string }> = {
  "search a place": { icon: "search", label: "Search a place" },
  measure: { icon: "measure", label: "Measure" },
  "reopen the card": { icon: "section-card", label: "Show the section's card" },
}

/**
 * A single floating tool, 30 square (Figma MapTile, `14:1505`). Search a
 * place and Measure sit at the left; "reopen the card" sits at the top right
 * while the section card is closed. A tile with nothing behind it yet still
 * shows, as drawn, says so in its name and does nothing.
 */
export function MapTile({
  tool,
  onClick,
  className,
}: {
  tool: MapTool
  /** What a press does. Left out: the tool is not built yet. */
  onClick?: () => void
  className?: string
}) {
  const { icon, label } = TILE[tool]
  return (
    <IconButton
      label={onClick ? label : `${label}: not built yet`}
      aria-disabled={onClick ? undefined : true}
      onClick={onClick}
      className={cn(
        "size-7.5 rounded-lg border-border bg-background text-strong-foreground shadow-float aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground",
        className
      )}
    >
      <Icon name={icon} />
    </IconButton>
  )
}
