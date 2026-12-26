import {
  useId,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react"

import { ColourSwatch } from "@/components/colour-swatch"
import { Icon } from "@/components/icons/icon"
import { Input } from "@/components/ui/input"
import { hexToHsv, hsvToHex, readHex, type Hsv } from "@/lib/colour"

const between = (n: number) => Math.min(1, Math.max(0, n))

/** Any colour, chosen by eye or by its code (Figma ColourPicker, `376:2518`). */
export function ColourPicker({
  value,
  onChange,
  warning,
}: {
  /** The colour as `#rrggbb`. */
  value: string
  /** Called with every colour on the way. */
  onChange: (hex: string) => void
  /** Why the colour may mislead; it can still be used. */
  warning?: string
}) {
  const id = useId()
  const [held, setHeld] = useState<Hsv>(() => hexToHsv(value))
  const [typed, setTyped] = useState<string | null>(null)
  const hsv = hsvToHex(held) === value ? held : hexToHsv(value)
  const wrong = typed !== null && readHex(typed) === null
  const pick = (next: Hsv) => {
    setHeld(next)
    setTyped(null)
    onChange(hsvToHex(next))
  }
  return (
    <div className="flex flex-col gap-2.5">
      <Track
        label="Shade"
        now={hsv.s * 100}
        max={100}
        says={`${Math.round(hsv.s * 100)}% strong, ${Math.round(hsv.v * 100)}% bright`}
        className="h-30 rounded-md"
        background={`linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))`}
        x={hsv.s}
        y={1 - hsv.v}
        colour={value}
        onMove={(s, y) => pick({ ...hsv, s, v: 1 - y })}
        onStep={(dx, dy) =>
          pick({
            ...hsv,
            s: between(hsv.s + dx * 0.02),
            v: between(hsv.v + dy * 0.02),
          })
        }
      />
      <Track
        label="Hue"
        now={hsv.h}
        max={360}
        says={`${Math.round(hsv.h)} degrees`}
        className="h-3 rounded-full"
        background="linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)"
        x={hsv.h / 360}
        y={0.5}
        colour={`hsl(${hsv.h} 100% 50%)`}
        onMove={(x) => pick({ ...hsv, h: x * 360 })}
        onStep={(dx, dy) =>
          pick({
            ...hsv,
            h: Math.min(360, Math.max(0, hsv.h + (dx || dy) * 4)),
          })
        }
      />
      <div className="relative">
        <ColourSwatch
          color={value}
          className="pointer-events-none absolute top-1/2 left-2.25 size-3 -translate-y-1/2"
        />
        <Input
          aria-label="Colour code"
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? `${id}-why` : undefined}
          value={typed ?? value}
          spellCheck={false}
          onChange={(event) => {
            setTyped(event.target.value)
            const hex = readHex(event.target.value)
            if (hex) {
              setHeld(hexToHsv(hex))
              onChange(hex)
            }
          }}
          onBlur={() => setTyped(null)}
          className="min-h-control-sm pl-7"
        />
      </div>
      {wrong && (
        <p id={`${id}-why`} className="type-micro text-destructive">
          Give a code, like #2f7d6b.
        </p>
      )}
      <Note>{warning}</Note>
    </div>
  )
}

function Note({ children }: { children?: ReactNode }) {
  return (
    <div role="status">
      {children && (
        <p className="flex items-start gap-1.5 type-micro text-foreground">
          <Icon name="warning" className="size-3.5" />
          {children}
        </p>
      )}
    </div>
  )
}

function Track({
  label,
  now,
  max,
  says,
  className,
  background,
  x,
  y,
  colour,
  onMove,
  onStep,
}: {
  label: string
  now: number
  max: number
  says: string
  className: string
  background: string
  x: number
  y: number
  colour: string
  onMove: (x: number, y: number) => void
  onStep: (dx: number, dy: number) => void
}) {
  const at = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) return
    onMove(
      between((event.clientX - box.left) / box.width),
      between((event.clientY - box.top) / box.height)
    )
  }
  const keys = (event: KeyboardEvent) => {
    const step = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowDown: [0, -1],
      ArrowUp: [0, 1],
    }[event.key]
    if (!step) return
    event.preventDefault()
    onStep(step[0], step[1])
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(now)}
      aria-valuetext={says}
      onKeyDown={keys}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        at(event)
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) at(event)
      }}
      className={`relative w-full cursor-pointer touch-none outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${className}`}
      style={{ background }}
    >
      <span
        aria-hidden="true"
        className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background ring-1 ring-foreground/20"
        style={{
          left: `${x * 100}%`,
          top: `${y * 100}%`,
          backgroundColor: colour,
        }}
      />
    </div>
  )
}
