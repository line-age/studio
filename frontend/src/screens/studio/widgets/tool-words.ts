import type { IconName } from "@/components/icons/icon"

/**
 * The Agent's tools as a person reads them (Figma "Agent: working states",
 * board 2, `127:368`). The Agent names the tool and sends its numbers; Studio
 * says what it does, with these words and icons, never the tool's code name.
 */
export type ToolKey =
  | "filter"
  | "style"
  | "column"
  | "store"
  | "count"
  | "places"
  | "journals"
  | "web"
  | "history"
  | "help"
  | "map"

/** What a finished tool leaves in the chat under its done line. */
export type ToolLeaves = "widget" | "chart" | "findings" | "steps" | "line"

export type Tool = {
  /** The tool's name in the table of board 2. */
  name: string
  icon: IconName
  /** The working line while it runs, before any count is known. */
  running: string
  /** The one word on its done line. */
  word: string
  leaves: ToolLeaves
}

export const TOOLS: Record<ToolKey, Tool> = {
  filter: {
    name: "Filter",
    icon: "filter",
    running: "Filtering sections",
    word: "Undo",
    leaves: "widget",
  },
  style: {
    name: "Style",
    icon: "colour",
    running: "Colouring the map",
    word: "Undo",
    leaves: "widget",
  },
  column: {
    name: "Column",
    icon: "column-add",
    running: "Working out a column",
    word: "Undo",
    leaves: "line",
  },
  store: {
    name: "Store",
    icon: "card",
    running: "Reading store",
    word: "Show",
    leaves: "widget",
  },
  count: {
    name: "Count",
    icon: "chart",
    running: "Counting",
    word: "Select",
    leaves: "chart",
  },
  places: {
    name: "Places",
    icon: "pin",
    running: "Reading the places along the line",
    word: "Show",
    leaves: "widget",
  },
  journals: {
    name: "Journals",
    icon: "journal",
    running: "Searching the journals",
    word: "Open",
    leaves: "widget",
  },
  web: {
    name: "Web",
    icon: "search",
    running: "Searching the web",
    word: "Open",
    leaves: "findings",
  },
  history: {
    name: "History",
    icon: "history",
    running: "Reading the changes",
    word: "Show",
    leaves: "widget",
  },
  // Figma draws Help with icon/book; the code's set has `help` for the same.
  help: {
    name: "Help",
    icon: "help",
    running: "Reading Help",
    word: "Open",
    leaves: "steps",
  },
  // Figma's icon/zoom-to is the code's `focus` (four corners round a dot).
  map: {
    name: "Map",
    icon: "focus",
    running: "Moving the map",
    word: "Show again",
    leaves: "line",
  },
}

/** The working line with a count, as board 1 has it: "Searching the web · source 3 of 12". */
export function runningWords(tool: ToolKey, progress?: string): string {
  const { running } = TOOLS[tool]
  return progress ? `${running} · ${progress}` : running
}
