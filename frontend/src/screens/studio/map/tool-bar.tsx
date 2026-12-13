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

/** A tool drawn in the bar with nothing behind it yet. */
function NotYet({ icon, label }: { icon: IconName; label: string }) {
  return (
    <IconButton
      label={`${label}: not built yet`}
      aria-disabled
      className="size-7.5 rounded-lg text-foreground aria-disabled:cursor-not-allowed aria-disabled:text-off-foreground [&_svg]:size-5"
    >
      <Icon name={icon} />
    </IconButton>
  )
}

/**
 * The bar that floats at the foot of the map (Figma ToolBar, `6:236`): the
 * tool in hand with the chevron to change it (Select, Lasso), then bookmark
 * and comment, a rule, undo and redo. The four after the chevron are drawn
 * and not built yet: they show, say so and do nothing.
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
      className="flex items-center gap-1 rounded-xl border bg-background p-1.75 shadow-float"
    >
      <IconButton
        label={`${current.label} (${current.key})`}
        on
        onClick={() => onToolChange(tool)}
        className={cn(
          "size-7.5 rounded-lg [&_svg]:size-5",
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
              className="h-7.5 w-4 rounded-md text-foreground"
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
