import { cn } from "@/lib/utils"

/** The three states a fact can be in, each with its word. */
type StatusWordKind = "unknown" | "cited" | "proposed"

const WORDS: Record<StatusWordKind, string> = {
  unknown: "Unknown",
  cited: "Cited",
  proposed: "Proposed",
}

/**
 * A state's word in its colour (Figma StatusWord, `3:165`). Unknown is the
 * orange word with a dotted underline: never a grey value, a blank or a
 * dash. A state colour always comes with its word.
 */
export function StatusWord({
  kind,
  children,
  className,
}: {
  /** Which state: Unknown, Cited or Proposed. */
  kind: StatusWordKind
  /** Other words in place of the state's own, as "Unknown name". */
  children?: string
  className?: string
}) {
  return (
    <span
      className={cn(
        "whitespace-nowrap",
        kind === "unknown" &&
          "type-label-strong text-state-unknown-foreground underline decoration-dotted underline-offset-2",
        kind === "cited" && "type-micro text-state-cited-foreground",
        kind === "proposed" && "type-micro text-state-proposed",
        className
      )}
    >
      {children ?? WORDS[kind]}
    </span>
  )
}
