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
  /** What the tour brings on screen first: the list, a selection, or the Agent panel. */
  needs?: "list" | "selection" | "agent"
}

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
      title: "The network",
      body: `The whole network: ${w.lines} first, then sections in no ${w.line} yet. Select a row to see its sections on the right.`,
      targets: ["sections"],
      needs: "list",
    },
    {
      id: "search",
      title: "Switch, search and filters",
      body: `Switch between everything, ${w.lines} only, or sections in no ${w.line}. Search by name or code. The button beside the search opens the filters.`,
      targets: ["list-tools"],
      needs: "list",
    },
    {
      id: "map",
      title: "The map",
      body: `Each line is a section: heavy in a ${w.line}, thin in none. Point at one for a quick summary.`,
      targets: ["map"],
    },
    {
      id: "layers",
      title: "The map key",
      body: 'The map key says what each line means. "List follows the map", below it, keeps the list to what is in view.',
      targets: ["layers", "map"],
    },
    {
      id: "select",
      title: "Selecting",
      body: `Click a line to select it. Hold ${addKeyName()} and click to add more, or draw a loop with the Lasso.`,
      targets: ["tools", "map"],
    },
    {
      id: "claims",
      title: "Claims",
      body: "What is known about your selection. Click a claim to see its sources. Unknown, in orange, means no source yet.",
      targets: ["claims"],
      needs: "selection",
    },
    {
      id: "changes",
      title: "Making changes",
      body: `Right click a section or a ${w.line} to change it, or press Shift+F10 on its row. Nothing changes until you save.`,
      targets: ["claims"],
      needs: "selection",
    },
    {
      id: "agent",
      title: "Ask the Agent",
      body: 'Select something and press "Ask the Agent", or right click and choose Ask. The Agent answers on saved data; on this sample it cannot yet.',
      targets: ["ask-agent", "agent"],
      needs: "selection",
    },
    {
      id: "agent-panel",
      title: "Asking the Agent",
      body: "Ask in your own words. Every answer comes with its sources. Not sure what to ask? Press Tab to take the example in the box.",
      targets: ["agent-panel"],
      needs: "agent",
    },
    {
      id: "agent-cards",
      title: "The Agent's cards",
      body: "The Agent changes nothing by itself. A change or a search comes back as a card, and it waits for your press.",
      targets: ["agent-panel"],
      needs: "agent",
    },
    {
      id: "settings",
      title: "Help",
      body: "That is all. Help runs this tour again any time.",
      targets: ["settings"],
    },
  ]
}

/** The steps as natural gas words them: for their ids and how many there are. */
export const HELP_STEPS = helpSteps(GAS_WORDS)

export interface HelpWord {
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
