import { useState } from "react"

import type { WidgetSpec } from "@/data/agent/widget-spec"

import { Widget } from "../widgets/widget"
import { WidgetBlocks } from "../widgets/widget-blocks"

/**
 * A widget the Agent sent, in the chat (Figma "One shell, nine blocks",
 * `115:1700`). The head's switch (Chart | Table) is the person's and stays in
 * this visit. A tool's actions are wired as each tool reaches the chat; until
 * then none is offered, since a button must do what it says.
 */
export function AgentWidget({
  spec,
}: {
  /** What the tool sent. */ spec: WidgetSpec
}) {
  const [chosen, setChosen] = useState(
    spec.meta?.kind === "switch" ? spec.meta.chosen : null
  )
  const meta =
    spec.meta?.kind === "switch" && chosen
      ? { ...spec.meta, chosen }
      : spec.meta
  return (
    <Widget spec={{ ...spec, meta, actions: [] }} onMeta={setChosen}>
      <WidgetBlocks blocks={spec.blocks} asTable={chosen === "Table"} />
    </Widget>
  )
}
