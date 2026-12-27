import {
  useEffect,
  useEffectEvent,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react"

import { cn } from "@/lib/utils"

import type { Arrow } from "./use-geometry-edit"

const isArrow = (key: string): key is Arrow =>
  ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)

/**
 * A dot on the line being edited (Figma PointHandle, `519:4179`): large for a
 * point, small between two for a new one, bigger with a halo while held, and
 * hollow with a halo while it has the focus, which is what Delete and the
 * arrows act on. A 24 target round a dot of 14 or 9.
 */
export function PointHandle({
  kind,
  label,
  held = false,
  focus,
  onPress,
  onEnter,
  onArrow,
  onDelete,
}: {
  kind: "point" | "midpoint"
  /** "Point 3 of 6". */
  label: string
  /** It is being dragged. */
  held?: boolean
  /** Goes up to give it the focus. */
  focus?: number
  onPress?: (event: ReactPointerEvent) => void
  /** Enter or Space on it. */
  onEnter?: () => void
  onArrow?: (arrow: Arrow, far: boolean) => void
  onDelete?: () => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focus !== undefined) ref.current?.focus({ preventScroll: true })
  }, [focus])

  // On the button itself, not through React: the map listens for the arrows
  // between here and React's root, and would move too.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const { key } = event
    if (onArrow && isArrow(key)) onArrow(key, event.shiftKey)
    else if (onDelete && (key === "Delete" || key === "Backspace")) onDelete()
    else return
    event.preventDefault()
    event.stopPropagation()
  })
  useEffect(() => {
    const button = ref.current
    const listen = (event: KeyboardEvent) => onKeyDown(event)
    button?.addEventListener("keydown", listen)
    return () => button?.removeEventListener("keydown", listen)
  }, [])

  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      data-point-handle
      onPointerDown={(event) => {
        if (event.button !== 0) return
        // Safari gives a button no focus on a click.
        event.currentTarget.focus({ preventScroll: true })
        onPress?.(event)
      }}
      onClick={(event) => {
        if (event.detail === 0) onEnter?.()
      }}
      className={cn(
        "group flex size-6 cursor-grab touch-none items-center justify-center rounded-full outline-none",
        held && "cursor-grabbing",
        (held || kind === "point") && "focus:bg-map-selected/22",
        held && "bg-map-selected/22",
        kind === "midpoint" &&
          "focus-visible:ring-2 focus-visible:ring-map-selected"
      )}
    >
      <span
        className={cn(
          "rounded-full",
          held
            ? "size-4 border-3 border-background bg-map-selected"
            : kind === "point"
              ? "size-3.5 border-3 border-background bg-map-selected group-focus:border-4 group-focus:border-map-selected group-focus:bg-background"
              : "size-2.25 border-2 border-map-selected bg-background"
        )}
      />
    </button>
  )
}
