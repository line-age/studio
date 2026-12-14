import { use } from "react"

import { FoundSet, type FoundSetAction } from "@/components/found-set"
import type { AgentAnswerRef, NextStep } from "@/data/agent/answer"
import { networkKey } from "@/data/network-words"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { AgentCards, WaysTaken } from "./agent-cards"

/*
 * What can be done next about a line of an answer (Figma section 34): stock
 * buttons under it, not a card, since a press spends and writes nothing.
 * Search and Add ask the Agent for the card that acts (the search card, the
 * change card), whose own button is the only one that does. Show selects the
 * section and moves the map to it; Set opens Edit on it. Once Search or Add
 * was pressed, the line keeps its words and loses its buttons: the card it
 * brought is below.
 */
export function AgentNextStep({
  line,
  note,
  ways,
  open,
}: {
  /** A lead's own line, when the next step is a block of its own. */
  line?: string
  /** Why it is a lead, in grey, under the line. */
  note?: string
  ways: readonly NextStep[]
  /** Opens a thing an answer names, as a click on its link does. */
  open: (ref: AgentAnswerRef) => void
}) {
  const { network } = useStudioData()
  const cards = use(AgentCards)
  const taken = use(WaysTaken)
  const edit = useStudio((s) => s.edit)
  const press = (way: NextStep) => {
    if (way.kind === "show")
      return open({ type: "feature", id: way.section_id })
    if (way.kind === "set")
      return edit({ kind: "edit-sections", sectionIds: [way.section_id] })
    cards.ask?.({
      words: way.label,
      about: [{ kind: "section", id: way.section_id }],
      network: networkKey(network),
      action: { kind: "way", offer: way.id },
    })
  }
  const actions: FoundSetAction[] = ways.map((way) => ({
    label: way.label,
    onPress: () => press(way),
  }))
  return (
    <FoundSet
      line={line}
      note={note}
      actions={actions}
      state={ways.some((way) => taken.has(way.id)) ? "past" : "current"}
    />
  )
}
