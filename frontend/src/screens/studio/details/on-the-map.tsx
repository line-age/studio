import { useId } from "react"

import { ColourPicker } from "@/components/colour-picker"
import { Icon } from "@/components/icons/icon"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

import { PALETTE } from "../map/pipeline-style"
import { reservedWarning } from "../map/reserved-colours"
import { GroupHead } from "./group-head"

const FIRST_OWN = "#2f7d6b"

/**
 * How a pipeline is drawn, in Details (issue #86, R14; Figma boards I and J,
 * `371:3310`, `374:3416`): its colour, from the ones offered or any other,
 * and whether its line and its name show. Each change shows at once and is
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
  const own =
    color !== null && !PALETTE.some((swatch) => swatch.color === color)
      ? color
      : null
  return (
    <GroupHead title="Style">
      <div className="flex min-h-control-xs items-center gap-1.5">
        <span
          id={`${id}-colour`}
          className="w-12 shrink-0 type-label text-foreground"
        >
          Colour
        </span>
        <div className="-mx-1 flex flex-1 items-center justify-between">
          <div
            role="radiogroup"
            aria-labelledby={`${id}-colour`}
            className="contents"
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
          <Popover>
            <PopoverTrigger
              aria-label={own ? `Your own colour: ${own}` : "Your own colour"}
              title="Your own colour"
              className="flex size-6 items-center justify-center rounded-full outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring"
            >
              {own ? (
                <Dot color={own} checked />
              ) : (
                <span className="flex size-4 items-center justify-center rounded-full border border-muted-foreground text-foreground">
                  <Icon name="plus" className="size-2.5" />
                </span>
              )}
            </PopoverTrigger>
            <PopoverContent
              align="end"
              aria-label="Your own colour"
              className="w-59.5"
            >
              <ColourPicker
                value={color ?? FIRST_OWN}
                onChange={onColorChange}
                warning={own ? reservedWarning(own) : undefined}
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>
      <label className="flex min-h-control-xs items-center gap-2 type-label text-foreground">
        <span className="min-w-0 flex-1">Show line</span>
        <Switch size="sm" checked={shown} onCheckedChange={onShownChange} />
      </label>
      <label className="flex min-h-control-xs items-center gap-2 type-label text-foreground">
        <span className="min-w-0 flex-1">Show name</span>
        <Switch size="sm" checked={label} onCheckedChange={onLabelChange} />
      </label>
    </GroupHead>
  )
}

function Dot({ color, checked }: { color?: string; checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-4 items-center justify-center rounded-full text-background",
        !color && "bg-foreground",
        checked &&
          "ring-[1.5px] ring-strong-foreground ring-offset-[1.5px] ring-offset-background"
      )}
      style={color ? { backgroundColor: color } : undefined}
    >
      {checked && <Icon name="check" className="size-2.5" />}
    </span>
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
      className="flex size-6 items-center justify-center rounded-full outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Dot color={color} checked={checked} />
    </button>
  )
}
