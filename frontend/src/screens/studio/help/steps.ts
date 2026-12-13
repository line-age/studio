/*
 * The words of Help. One list feeds both the tour card and the Help dialog,
 * so an area reads the same in each. A step covers only what works today:
 * add one here when a feature lands, and give its area a `data-tour` name.
 */

import helpFile from "@/data/help-words.json"
import { GAS_WORDS, type NetworkWords } from "@/data/network-words"

import { addKeyName } from "../map/click-selection"

export interface HelpStep {
  id: string
  title: string
  body: string
  /**
   * The `data-tour` names of the area, first one found wins. None means the
   * step is about the whole screen and its card sits in the middle.
   */
  targets: readonly string[]
  /**
   * What the tour brings on screen first: the left list, the table, the
   * right panel's Details or History for a section, or the Agent.
   */
  needs?: "list" | "table" | "details" | "history" | "agent"
}

/*
 * The areas, by their `data-tour` names, in the redesign's regions: the left
 * list (`sections`), the table's bar (`table-bar`), the map (`map`) with its
 * tools (`tools`) and a section's card (`map-card`), the right panel's
 * Details (`details`) and its History tab (`history`), the Agent button
 * (`agent`) and the Agent (`agent-panel`), and Help (`help`). Where an area
 * may not be drawn (the map without a token, a test without the map), the
 * region around it is the fallback.
 */
export function helpSteps(w: NetworkWords): readonly HelpStep[] {
  return [
    {
      id: "intro",
      title: "Welcome to Studio",
      body: `Here you check traced ${w.line} sections and record what is known about each, always with its source. Let us show you around.`,
      targets: [],
    },
    {
      id: "sections",
      title: "The left list",
      body: `All sections, Unplaced (sections in no ${w.line} yet), then each ${w.line}. A click chooses what the map and the table show; it never changes what you selected.`,
      targets: ["sections"],
      needs: "list",
    },
    {
      id: "table",
      title: "The table",
      body: "Every section of what you chose, one row each. Its bar has Filter, Group, Search and Columns. Click a cell to change its value; Enter saves it, Esc leaves it as it was.",
      targets: ["table-bar", "table"],
      needs: "table",
    },
    {
      id: "map",
      title: "The map",
      body: `Each line is a section: heavy in a ${w.line}, thin in none, dotted where a claim is Unknown. Click one to open its card at the top right of the map.`,
      targets: ["map"],
    },
    {
      id: "select",
      title: "Selecting",
      body: `Click a line to select it. Hold ${addKeyName()} and click to add more, or draw a loop with the Lasso. A bar then says how many you selected, with Ask. Esc or a click on empty map clears it.`,
      targets: ["tools", "map"],
    },
    {
      id: "map-card",
      title: "The section's card",
      body: "The section you clicked, at the top right of the map: its name and code, then each claim, a label over its value. Close it, or move it into the right panel.",
      targets: ["map-card", "map"],
      needs: "details",
    },
    {
      id: "details",
      title: "Details",
      body: "The thing you clicked last. Each row is a claim: open it to see what was said and the sources that say so. Unknown, in orange, means no source yet. Click a value to change it.",
      targets: ["details", "claims"],
      needs: "details",
    },
    {
      id: "history",
      title: "History",
      body: "Every change to what you clicked, newest first: who changed which claim of what, the value, and when.",
      targets: ["history", "details", "claims"],
      needs: "history",
    },
    {
      id: "agent",
      title: "Ask the Agent",
      body: 'The Agent button at the top left opens the Agent beside the list. Or select sections and press "Ask" in the bar over the map. The Agent answers on saved data; on this sample it cannot yet.',
      targets: ["agent"],
    },
    {
      id: "agent-panel",
      title: "Asking the Agent",
      body: "Ask in your own words. Every answer comes with its sources. Not sure what to ask? Press Tab to take the example in the box.",
      targets: ["agent-panel"],
      needs: "agent",
    },
    {
      id: "agent-waiting",
      title: "What waits for you",
      body: "The Agent changes nothing by itself. A change, or a search that costs, waits in a row with one button, until you press it. What it did shows as a line, with Undo where it can.",
      targets: ["agent-panel"],
      needs: "agent",
    },
    {
      id: "help",
      title: "Help",
      body: "That is all. Help runs this tour again any time.",
      targets: ["help"],
    },
  ]
}

/** The steps as natural gas words them: for their ids and how many there are. */
export const HELP_STEPS = helpSteps(GAS_WORDS)

interface HelpWord {
  term: string
  meaning: string
}

/**
 * The words a new reviewer meets on the screen, from `src/data/help-words.json`:
 * the Agent's file (`agent/contract/help-words.json`), which answers "what is a
 * section" with the same meanings. A test holds the two copies equal. A slot in
 * braces is the network's word; a network with no size fact reads
 * `meaning_without_size` where a word has one.
 */
export function helpWords(w: NetworkWords): readonly HelpWord[] {
  const slots: Record<string, string> = {
    Line: w.Line,
    line: w.line,
    whole: w.whole,
    "size.word": w.size?.word ?? "",
    "size.attribute": w.size?.attribute ?? "",
  }
  const fill = (text: string) =>
    text.replace(
      /\{([A-Za-z]+(?:\.[a-z]+)?)\}/g,
      (_, slot: string) => slots[slot]
    )
  return helpFile.words.map((word) => ({
    term: fill(word.term),
    meaning: fill((!w.size && word.meaning_without_size) || word.meaning),
  }))
}

/** The words as natural gas has them. */
export const HELP_WORDS = helpWords(GAS_WORDS)
