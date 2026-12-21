import { DoneAction, DoneLine } from "@/components/done-line"
import type { IconName } from "@/components/icons/icon"

/** The five ways a step ends (Figma `127:801`). None of them is silent. */
type StepEnding = "done" | "nothing" | "stopped" | "failed" | "cannot"

/** The one word each ending offers; Cannot offers none. */
const WORD: Record<StepEnding, string | null> = {
  done: null,
  nothing: "Widen",
  stopped: "Go on",
  failed: "Try again",
  cannot: null,
}

/**
 * The icon an ending draws whatever the tool: a cross for stopped and failed
 * (red when failed), a dash for what the Agent does not do.
 */
const ICON: Record<StepEnding, IconName | null> = {
  done: null,
  nothing: null,
  stopped: "close",
  failed: "close",
  cannot: "minus",
}

/**
 * The line a step leaves when it ends: the tool's icon, what happened in one
 * sentence, and one thing to press. Done takes the tool's own word (Undo,
 * Show, Select); Nothing found offers Widen and says what was searched, so
 * "nothing" can be trusted; Stopped offers Go on; Failed says nothing was
 * changed and offers Try again; Cannot is a fixed line with no retry.
 */
export function StepEnd({
  ending,
  sentence,
  icon,
  doneWord,
  onPress,
}: {
  ending: StepEnding
  /** "Searched 3 journals, 1929 to 1931: no passage names Pell Creek". */
  sentence: string
  /** The tool's icon; the sparkle when no tool made it. */
  icon?: IconName
  /** A done step's word, the tool's (`tool-words.ts`): Undo, Show, Select. */
  doneWord?: string
  /** The word pressed. */
  onPress?: () => void
}) {
  const word = ending === "done" ? (doneWord ?? null) : WORD[ending]
  return (
    <DoneLine
      sentence={sentence}
      icon={ICON[ending] ?? icon}
      failed={ending === "failed"}
      word={
        word && onPress ? (
          <DoneAction onClick={onPress}>{word}</DoneAction>
        ) : undefined
      }
    />
  )
}
