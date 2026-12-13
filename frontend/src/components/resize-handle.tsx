import { useRef, type KeyboardEvent, type PointerEvent } from "react"

import { cn } from "@/lib/utils"

/**
 * The draggable edge of a panel: its right edge, its left with
 * `edge="left"`, or its top with `edge="top"` (the table drawer under the
 * map). Put it inside a `relative` panel; it sits just inside the edge.
 * Drag, or use the arrow keys; a double click or Home goes back to the
 * panel's own size. Not in Figma, where the edge is the panel's border
 * line: the handle shows only while pointed at, dragged or focused. The
 * owner asked for it on 2026-11-12 (sides) and 2026-12-13 (the table).
 */
export function ResizeHandle({
  label,
  size,
  min,
  max,
  onResize,
  onReset,
  onDraggingChange,
  edge = "right",
  className,
}: {
  label: string
  /** The panel's current width, or height on the top edge, in pixels. */
  size: number
  min: number
  max: number
  onResize: (size: number) => void
  onReset: () => void
  onDraggingChange?: (dragging: boolean) => void
  /** Which edge of the panel the handle is on. */
  edge?: "left" | "right" | "top"
  className?: string
}) {
  const drag = useRef<{ at: number; size: number } | null>(null)
  const across = edge === "top"
  // Which way the pointer grows the panel: right, left, or up.
  const sign = edge === "right" ? 1 : -1
  const clamp = (value: number) =>
    Math.round(Math.min(max, Math.max(min, value)))
  const at = (event: PointerEvent) => (across ? event.clientY : event.clientX)

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { at: at(event), size }
    onDraggingChange?.(true)
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    onResize(clamp(drag.current.size + sign * (at(event) - drag.current.at)))
  }
  const onPointerUp = () => {
    if (drag.current) onDraggingChange?.(false)
    drag.current = null
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 64 : 16
    const [grow, shrink] = across
      ? ["ArrowUp", "ArrowDown"]
      : edge === "right"
        ? ["ArrowRight", "ArrowLeft"]
        : ["ArrowLeft", "ArrowRight"]
    if (event.key === grow) onResize(clamp(size + step))
    else if (event.key === shrink) onResize(clamp(size - step))
    else if (event.key === "Home") onReset()
    else if (event.key === "End") onResize(clamp(max))
    else return
    event.preventDefault()
    // Keys stay with the edge: a table under it must not scroll too.
    event.stopPropagation()
  }

  return (
    <div
      role="separator"
      // A separator's orientation is its line's: the top edge is a row.
      aria-orientation={across ? "horizontal" : "vertical"}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(size)}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      className={cn(
        "group absolute z-10 flex touch-none outline-none",
        across
          ? "inset-x-0 top-0 h-1.5 cursor-row-resize items-start"
          : "inset-y-0 w-1.5 cursor-col-resize",
        edge === "right" && "right-0 justify-end",
        edge === "left" && "left-0 justify-start",
        className
      )}
    >
      <span
        className={cn(
          "bg-primary opacity-0 transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100",
          across ? "h-0.5 w-full" : "w-0.5"
        )}
      />
    </div>
  )
}
