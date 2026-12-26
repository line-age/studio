import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/*
 * The app's mark (logo A, "Editions"): an L drawn as a line, with two earlier
 * editions of it behind, fainter. The same network at three dates. It is the
 * only drawing of the mark: the top bar and the sign-in card use this part. Its motion is in `index.css` (`.app-mark`).
 */

/** Earliest edition first; the last is the line as it is now. */
const EDITIONS = [
  { d: "M19 7V10a3 3 0 0 0 3 3H24", opacity: 0.38 },
  { d: "M14 7V14a4 4 0 0 0 4 4H24", opacity: 0.66 },
  { d: "M9 7V19a4 4 0 0 0 4 4H24", opacity: 1 },
] as const

/**
 * What the mark is doing. `still`; `thinking` lights the editions one
 * after another, latest first, while the network is read or a person signs
 * in; `grow` plays once. The Agent's own icon is `agent-icon.tsx`.
 */
type AppMarkState = "still" | "thinking" | "grow"

export function AppMark({
  state = "still",
  fit = "tile",
  className,
  ...props
}: {
  state?: AppMarkState
  /**
   * `tile`: drawn with the room it needs inside a square tile (top bar,
   * sign-in). `icon`: cropped and stroked as the icon set is, to stand among
   * icons (the rail, a step line).
   */
  fit?: "tile" | "icon"
} & Omit<ComponentProps<"svg">, "children">) {
  const icon = fit === "icon"
  return (
    <svg
      viewBox={icon ? "6 5 20 20" : "0 0 32 32"}
      fill="none"
      stroke="currentColor"
      strokeWidth={icon ? 1.5 : 3.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-state={state}
      className={cn("app-mark size-4 shrink-0", className)}
      {...props}
    >
      {EDITIONS.map(({ d, opacity }) => (
        <path
          key={d}
          d={d}
          strokeOpacity={opacity}
          pathLength={1}
          vectorEffect={icon ? "non-scaling-stroke" : undefined}
        />
      ))}
    </svg>
  )
}
