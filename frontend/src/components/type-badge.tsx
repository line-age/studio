import { cn } from "@/lib/utils"

/**
 * A fact's type in a table head (Figma TypeBadge, `3:168`): "A" for text,
 * "123" for a number or a year. Decoration beside the head's words, so it is
 * hidden from a screen reader.
 */
export function TypeBadge({
  type,
  className,
}: {
  /** Text, or a number or year. */
  type: "text" | "number"
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center rounded-sm bg-border px-0.75 py-px type-badge text-foreground",
        className
      )}
    >
      {type === "text" ? "A" : "123"}
    </span>
  )
}
