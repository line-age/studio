import { useMemo, type KeyboardEvent } from "react"

import { sectionsOn, type AgentRef } from "@/data/question"

import { useRegions } from "./left-panel-context"
import { useSelectionGroups, useStudioData } from "./studio-data"
import {
  attachedToQuestion,
  useStudio,
  type AgentAttachment,
} from "./studio-store"

/** What is selected now, as attachments: one per pipeline touched. */
export function useSelectionAttachments(): AgentAttachment[] {
  return useSelectionGroups().map((group) => ({
    pipelineId: group.summary.id,
    // A whole pipeline is "all" of it. A group (an edition, no pipeline) is
    // only a way of listing: it goes as its sections, which still mean the
    // same after the list is grouped another way.
    sectionIds:
      group.whole && !group.summary.unassigned
        ? "all"
        : group.sections.map((s) => s.id),
  }))
}

export function useAttachedToQuestion(): AgentAttachment[] {
  const agentAttachments = useStudio((s) => s.agentAttachments)
  const agentSelection = useStudio((s) => s.agentSelection)
  return useMemo(
    () => attachedToQuestion({ agentAttachments, agentSelection }),
    [agentAttachments, agentSelection]
  )
}

/** How many sections the question being written carries. */
export function useQuestionSectionCount(): number {
  const { network } = useStudioData()
  const attachments = useAttachedToQuestion()
  return sectionsOn(
    attachments,
    (id) => network.sections.filter((s) => s.pipelineId === id).length
  )
}

/**
 * Hands `items` to the Agent: attaches them to the next question, opens the
 * Agent panel and puts the cursor in the message box.
 */
export function useAskAgent(): (
  items: AgentAttachment[],
  more?: { refs?: readonly AgentRef[]; words?: string }
) => void {
  const ask = useStudio((s) => s.askAgent)
  const { show } = useRegions()
  return (items, more) => {
    ask(items, more)
    show("agent")
  }
}

export function useAskAboutSelection(): (items: AgentAttachment[]) => void {
  const ask = useStudio((s) => s.askAboutSelection)
  const { show } = useRegions()
  return (items) => {
    ask(items)
    show("agent")
  }
}

/**
 * Shift+F10 opens the menu on a focused row, as the menu key does. A Mac
 * keyboard has no menu key, and the browser there does not turn Shift+F10
 * into a context menu by itself, so without this a keyboard could not reach
 * any change. The menu opens at the row's lower left.
 */
export function openFromKeyboard(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "F10" || !event.shiftKey) return
  event.preventDefault()
  const row = event.currentTarget.getBoundingClientRect()
  event.currentTarget.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: row.left,
      clientY: row.bottom,
    })
  )
}
