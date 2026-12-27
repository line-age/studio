import { Icon, type IconName } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

import {
  MAP_BUTTON,
  MAP_GAP,
  MAP_SURFACE,
  releaseAfterPointer,
} from "./map-control"

import type { MapTool } from "../studio-store"

const TOOLS: Record<MapTool, { icon: IconName; label: string; key: string }> = {
  select: { icon: "tool-select", label: "Select", key: "V" },
  lasso: { icon: "tool-lasso", label: "Lasso", key: "L" },
}

const isTool = (value: unknown): value is MapTool =>
  value === "select" || value === "lasso"

/**
 * A tool drawn in the bar with nothing behind it yet: in the bar's normal
 * icon colour, as Figma draws it, saying so in its tooltip and name.
 */
function NotYet({ icon, label }: { icon: IconName; label: string }) {
  return (
    <IconButton
      label={`${label}: not built yet`}
      aria-disabled
      className={cn(
        MAP_BUTTON,
        "text-foreground hover:bg-transparent active:bg-transparent aria-disabled:cursor-not-allowed"
      )}
    >
      <Icon name={icon} />
    </IconButton>
  )
}

/**
 * The bar that floats at the foot of the map (Figma ToolBar, `6:236`): the
 * tool in hand with the chevron to change it (Select, Lasso), then comment;
 * tools in the map's one size system (`map-control.ts`). Bookmark, Undo and
 * Redo are left out while nothing stands behind them (the owner,
 * 2026-12-13). Edit geometry stands between them for one section whose map
 * can be shown; editing puts its own bar here (`geometry-edit-bar.tsx`). Comment is drawn and not built yet: it shows in the normal
 * icon colour, says so in its tooltip and does nothing.
 */
export function ToolBar({
  tool,
  onToolChange,
  onEditGeometry,
}: {
  /** The tool in hand. */
  tool: MapTool
  onToolChange: (tool: MapTool) => void
  /**
   * Edits the geometry of the one section selected. Left out, the tool is
   * not in the bar: nothing, several, or one whose map cannot be shown.
   */
  onEditGeometry?: (fromKeyboard: boolean) => void
}) {
  const current = TOOLS[tool]
  return (
    <div
      role="toolbar"
      aria-label="Map tools"
      className={cn(MAP_SURFACE, MAP_GAP, "flex items-center p-1")}
    >
      <IconButton
        label={`${current.label} (${current.key})`}
        on
        onClick={(event) => {
          onToolChange(tool)
          releaseAfterPointer(event)
        }}
        className={cn(
          MAP_BUTTON,
          "bg-primary text-primary-foreground hover:bg-primary-hover hover:text-primary-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary-hover"
        )}
      >
        <Icon name={current.icon} />
      </IconButton>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <IconButton
              label="Change the tool"
              className="-mx-1 h-7.5! w-4! rounded-md text-foreground [&_svg]:size-4"
            />
          }
        >
          <Icon name="chevron-down" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="min-w-40">
          <DropdownMenuRadioGroup
            value={tool}
            onValueChange={(value) => {
              if (isTool(value)) onToolChange(value)
            }}
          >
            {(["select", "lasso"] as const).map((id) => (
              // Picking a tool closes the menu: left open, it would catch
              // the first press on the map, and a Lasso drawn then drew nothing.
              <DropdownMenuRadioItem key={id} value={id} closeOnClick>
                <Icon name={TOOLS[id].icon} />
                {TOOLS[id].label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {onEditGeometry && (
        <IconButton
          label="Edit geometry"
          onClick={(event) => onEditGeometry(event.detail === 0)}
          className={cn(MAP_BUTTON, "text-foreground")}
        >
          <Icon name="edit-geometry" />
        </IconButton>
      )}
      <NotYet icon="comment" label="Comment" />
    </div>
  )
}
