import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

import {
  MAP_ARRIVE,
  MAP_BAR_ARRIVE,
  MAP_BUTTON,
  MAP_GAP,
  MAP_SURFACE,
} from "./map-control"

/**
 * The bar in the ToolBar's place while a section's geometry is edited (Figma
 * ToolBar "editing", `519:4179`): Undo, Redo, Cancel, Save and nothing else
 * (the owner, 2026-12-27). While a save runs none of them does anything.
 */
export function GeometryEditBar({
  onUndo,
  onRedo,
  onCancel,
  onSave,
  saving = false,
}: {
  /** Takes back the last change; none when there is none. */
  onUndo?: () => void
  onRedo?: () => void
  onCancel: () => void
  /** None while nothing has changed, or the map cannot be shown. */
  onSave?: () => void
  saving?: boolean
}) {
  return (
    <div
      role="toolbar"
      aria-label="Edit geometry"
      aria-busy={saving}
      data-lifts-toasts
      className={cn(MAP_SURFACE, MAP_GAP, MAP_ARRIVE, "flex items-center p-1")}
    >
      <IconButton
        label="Undo"
        disabled={saving || !onUndo}
        onClick={onUndo}
        className={cn(MAP_BUTTON, "text-foreground")}
      >
        <Icon name="undo" />
      </IconButton>
      <IconButton
        label="Redo"
        disabled={saving || !onRedo}
        onClick={onRedo}
        className={cn(MAP_BUTTON, "text-foreground")}
      >
        <Icon name="redo" />
      </IconButton>
      <Separator
        orientation="vertical"
        className="h-7.5! shrink-0 self-center"
      />
      <Button variant="outline" size="sm" disabled={saving} onClick={onCancel}>
        Cancel
      </Button>
      <Button size="sm" disabled={saving || !onSave} onClick={onSave}>
        {saving ? "Saving" : "Save"}
      </Button>
    </div>
  )
}

/**
 * What a person needs to know while editing, one line at the top of the map
 * where the selection bar stands otherwise (the owner, 2026-12-27). Always
 * there, empty or not, so a screen reader hears each new line.
 */
export function GeometryEditNote({
  note,
}: {
  note: { words: string; nonce: number } | null
}) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-3 right-13.5 left-3 flex justify-center"
    >
      {note && (
        <p
          key={note.nonce}
          className={cn(
            MAP_SURFACE,
            MAP_BAR_ARRIVE,
            "flex min-h-10 max-w-full items-center px-3 type-label-strong text-strong-foreground"
          )}
        >
          {note.words}
        </p>
      )}
    </div>
  )
}
