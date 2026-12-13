import { Icon, type IconName } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

import type { MapTool } from "../studio-store"

const TOOLS: Record<MapTool, { icon: IconName; label: string; key: string }> = {
  select: { icon: "tool-select", label: "Select", key: "V" },
  lasso: { icon: "tool-lasso", label: "Lasso", key: "L" },
}

const isTool = (value: unknown): value is MapTool =>
  value === "select" || value === "lasso"

/**
 * A 30 square tool with its 20 icon, radius 7 (Figma `6:223`). `!`: the
 * class merger does not know the button's `size-control-xs` is a size, so
 * both would stay and the 24 would win.
 */
const TOOL = "size-7.5! rounded-lg [&_svg]:size-5"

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
        TOOL,
        "text-foreground hover:bg-transparent active:bg-transparent aria-disabled:cursor-not-allowed"
      )}
    >
      <Icon name={icon} />
    </IconButton>
  )
}

/**
 * The bar that floats at the foot of the map (Figma ToolBar, `6:236`): the
 * tool in hand with the chevron to change it (Select, Lasso), then bookmark
 * and comment, a rule, undo and redo; 204 by 50, padding 7, gaps of 3.5. The
 * four after the chevron are drawn and not built yet: they show in the
 * normal icon colour, say so in their tooltip and do nothing.
 */
export function ToolBar({
  tool,
  onToolChange,
}: {
  /** The tool in hand. */
  tool: MapTool
  onToolChange: (tool: MapTool) => void
}) {
  const current = TOOLS[tool]
  return (
    <div
      role="toolbar"
      aria-label="Map tools"
      className="flex items-center gap-[3.5px] rounded-xl border bg-background p-1.75 shadow-float"
    >
      <IconButton
        label={`${current.label} (${current.key})`}
        on
        onClick={() => onToolChange(tool)}
        className={cn(
          TOOL,
          "bg-primary text-primary-foreground hover:bg-primary-hover hover:text-primary-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        )}
      >
        <Icon name={current.icon} />
      </IconButton>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <IconButton
              label="Change the tool"
              className="h-7.5! w-4! rounded-md text-foreground [&_svg]:size-4"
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
              <DropdownMenuRadioItem key={id} value={id}>
                <Icon name={TOOLS[id].icon} />
                {TOOLS[id].label}
                <DropdownMenuShortcut>{TOOLS[id].key}</DropdownMenuShortcut>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <NotYet icon="bookmark" label="Bookmark" />
      <NotYet icon="comment" label="Comment" />
      <div aria-hidden="true" className="h-8.5 w-px bg-input" />
      <NotYet icon="undo" label="Undo" />
      <NotYet icon="redo" label="Redo" />
    </div>
  )
}
