import type { IconName } from "@/components/icons/icon"
import type { ToolKey } from "@/data/agent/widget-spec"

export type { ToolKey }

/** What a finished tool leaves in the chat under its done line. */
type ToolLeaves = "widget" | "chart" | "findings" | "steps" | "line"

type Tool = {
  /** The tool's name in the table of board 2. */
  name: string
  icon: IconName
  /** The working line while it runs, before any count is known. */
  running: string
  /** What its done line says before its own details: "Counted from the records". */
  done: string
  /** What it could not do, for a failed step: "Couldn't count. Nothing was changed." */
  could: string
  /** The one word on its done line. */
  word: string
  leaves: ToolLeaves
}

/**
 * The Agent's tools as a person reads them (Figma "Agent: working states",
 * board 2, `127:368`). The Agent names the tool and sends its numbers; Studio
 * says what it does, with these words and icons, never the tool's code name.
 */
export const TOOLS: Record<ToolKey, Tool> = {
  filter: {
    name: "Filter",
    icon: "filter",
    running: "Filtering sections",
    done: "Filtered the sections",
    could: "filter the sections",
    word: "Undo",
    leaves: "widget",
  },
  style: {
    name: "Style",
    icon: "colour",
    running: "Colouring the map",
    done: "Coloured the map",
    could: "colour the map",
    word: "Undo",
    leaves: "widget",
  },
  column: {
    name: "Column",
    icon: "column-add",
    running: "Working out a column",
    done: "Added a column to the table",
    could: "work out the column",
    word: "Undo",
    leaves: "line",
  },
  store: {
    name: "Records",
    icon: "card",
    running: "Reading the records",
    done: "Read the records",
    could: "read the records",
    word: "Show",
    leaves: "widget",
  },
  count: {
    name: "Count",
    icon: "chart",
    running: "Counting",
    done: "Counted from the records",
    could: "count",
    word: "Select",
    leaves: "chart",
  },
  places: {
    name: "Places",
    icon: "pin",
    running: "Reading the places along the line",
    done: "Found the places along the line",
    could: "read the places along the line",
    word: "Show",
    leaves: "widget",
  },
  journals: {
    name: "Journals",
    icon: "journal",
    running: "Searching the journals",
    done: "Searched the journals",
    could: "search the journals",
    word: "Open",
    leaves: "widget",
  },
  web: {
    name: "Web",
    icon: "search",
    running: "Searching the web",
    done: "Searched the web",
    could: "search the web",
    word: "Open",
    leaves: "findings",
  },
  history: {
    name: "History",
    icon: "history",
    running: "Reading the changes",
    done: "Read the changes",
    could: "read the changes",
    word: "Show",
    leaves: "widget",
  },
  // Figma draws Help with icon/book; the code's set has `help` for the same.
  help: {
    name: "Help",
    icon: "help",
    running: "Reading Help",
    done: "Read Help",
    could: "read Help",
    word: "Open",
    leaves: "steps",
  },
  // Figma's icon/zoom-to is the code's `focus` (four corners round a dot).
  map: {
    name: "Map",
    icon: "focus",
    running: "Moving the map",
    done: "Moved the map",
    could: "move the map",
    word: "Show again",
    leaves: "line",
  },
}

/** The working line with a count, as board 1 has it: "Searching the web · source 3 of 12". */
export function runningWords(tool: ToolKey, progress?: string): string {
  const { running } = TOOLS[tool]
  return progress ? `${running} · ${progress}` : running
}

/** A finished tool's line: what it did, or that it could not and nothing changed. */
export function finishedWords(
  tool: ToolKey,
  ending: "done" | "failed" | "nothing" = "done"
): string {
  const { done, could } = TOOLS[tool]
  if (ending === "failed") return `Couldn't ${could}. Nothing was changed.`
  return ending === "nothing" ? `${done}: nothing found` : done
}
