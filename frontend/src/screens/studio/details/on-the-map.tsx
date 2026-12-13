import { useId } from "react"

import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

import { PALETTE } from "../map/pipeline-style"

/**
 * A pipeline's "On the map" rows in Details (issue #86, R14): Colour from a
 * fixed palette that leaves out the state colours and the selection blue,
 * Label (its name along its line) and Lines (shown or hidden, the same
 * state as Hide on map in the left list). Each change shows at once and is
 * kept in this browser; nothing is saved for others.
 */
export function OnTheMap({
  color,
  onColorChange,
  label,
  onLabelChange,
  shown,
  onShownChange,
}: {
  /** The pipeline's colour; null draws it in the plain line colour. */
  color: string | null
  onColorChange: (color: string | null) => void
  /** Its name runs along its line. */
  label: boolean
  onLabelChange: (label: boolean) => void
  /** Its lines are drawn. */
  shown: boolean
  onShownChange: (shown: boolean) => void
}) {
  const id = useId()
  return (
    <section aria-labelledby={`${id}-head`} className="flex flex-col">
      <h3
        id={`${id}-head`}
        className="px-3 py-2 type-micro-strong text-muted-foreground"
      >
        On the map
      </h3>
      <div className="flex min-h-6 items-center gap-2 px-3 py-1">
        <span
          id={`${id}-colour`}
          className="w-20 shrink-0 type-meta text-muted-foreground"
        >
          Colour
        </span>
        <div
          role="radiogroup"
          aria-labelledby={`${id}-colour`}
          className="flex flex-wrap items-center gap-0.5"
        >
          <Swatch
            name="None"
            checked={color === null}
            onPick={() => onColorChange(null)}
          />
          {PALETTE.map((swatch) => (
            <Swatch
              key={swatch.color}
              name={swatch.name}
              color={swatch.color}
              checked={color === swatch.color}
              onPick={() => onColorChange(swatch.color)}
            />
          ))}
        </div>
      </div>
      <label className="flex min-h-6 items-center gap-2 px-3 py-1">
        <span className="w-20 shrink-0 type-meta text-muted-foreground">
          Label
        </span>
        <Switch checked={label} onCheckedChange={onLabelChange} />
        <span className="type-label text-foreground">
          {label ? "Name along the line" : "No name"}
        </span>
      </label>
      <label className="flex min-h-6 items-center gap-2 px-3 py-1">
        <span className="w-20 shrink-0 type-meta text-muted-foreground">
          Lines
        </span>
        <Switch checked={shown} onCheckedChange={onShownChange} />
        <span className="type-label text-foreground">
          {shown ? "Shown" : "Hidden"}
        </span>
      </label>
    </section>
  )
}

function Swatch({
  name,
  color,
  checked,
  onPick,
}: {
  name: string
  /** Left out: "None", the plain line colour. */
  color?: string
  checked: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={name}
      title={name}
      onClick={onPick}
      className="flex size-6 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-4 rounded-full",
          !color && "border border-border bg-foreground",
          checked &&
            "ring-2 ring-strong-foreground ring-offset-2 ring-offset-background"
        )}
        style={color ? { backgroundColor: color } : undefined}
      />
    </button>
  )
}
