import type { ComponentProps } from "react"

import { Icon } from "@/components/icons/icon"
import { cn } from "@/lib/utils"

/**
 * The Agent, wherever it does something or can be asked: the twin sparkle
 * (Figma `365:3363`; the owner, 2026-12-26). The app mark stays the app's own.
 * `working` twinkles for as long as the Agent works; `arrive` plays once; a
 * still one inside a button moves once when the button is pointed at. The
 * motion is in `index.css` (`.agent-icon`); reduced motion stops it.
 */
export function AgentIcon({
  state = "still",
  className,
  ...props
}: {
  /** What the Agent is doing: nothing, working, or just come into view. */
  state?: "still" | "working" | "arrive"
} & Omit<ComponentProps<typeof Icon>, "name">) {
  return (
    <Icon
      name="ask"
      data-state={state}
      className={cn("agent-icon", className)}
      {...props}
    />
  )
}
