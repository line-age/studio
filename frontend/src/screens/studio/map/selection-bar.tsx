import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { formatCount, plural } from "@/data/derive"

import { useAskAgent, useSelectionAttachments } from "../add-to-agent"
import { useHelp } from "../help/help-store"
import { HELP_STEPS } from "../help/steps"
import { useStudioData } from "../studio-data"
import { agentBarShown, useStudio, type StudioState } from "../studio-store"
import { useWords } from "../words-context"

/**
 * The SelectionBar while several sections are selected, whatever made the
 * selection (a lasso, a click with Shift, a group's box, the chat, a link),
 * until the person puts it away; a new selection brings it back. One
 * section has its card instead. The Help tour shows it too, on the step
 * that explains it.
 */
export function AgentBar() {
  const selected = useStudio((s) => s.selection)
  const offered = useStudio(agentBarShown)
  const touring = useHelp(
    (s) => s.step !== null && HELP_STEPS[s.step].id === "agent"
  )
  const shown = (offered && selected.size > 1) || (touring && selected.size > 0)
  return shown ? <AgentBarShown /> : null
}

/**
 * The rule that made the selection, while it is the one the chat made: once
 * the person changes the selection the bar is back to the plain count.
 */
export const chatRule = (
  s: Pick<StudioState, "chatView" | "selection">
): string => (s.chatView?.selection === s.selection ? s.chatView.rule : "")

function AgentBarShown() {
  const w = useWords()
  const { network } = useStudioData()
  const selection = useStudio((s) => s.selection)
  const hidden = useStudio((s) => s.hiddenPipelines)
  const toggleHidden = useStudio((s) => s.toggleHidden)
  const dismiss = useStudio((s) => s.dismissAgentBar)
  const attachments = useSelectionAttachments()
  const askAgent = useAskAgent()
  const rule = useStudio(chatRule)
  const sections = network.sections.filter((s) => selection.has(s.id))
  const onHidden = [
    ...new Set(
      sections.flatMap((s) =>
        s.pipelineId !== null && hidden.has(s.pipelineId) ? [s.pipelineId] : []
      )
    ),
  ]
  const hiddenCount = sections.filter(
    (s) => s.pipelineId !== null && hidden.has(s.pipelineId)
  ).length
  return (
    <SelectionBar
      sections={plural(sections.length, "section")}
      rule={rule}
      hidden={
        hiddenCount > 0
          ? {
              label: `${formatCount(hiddenCount)} on a hidden ${w.line}`,
              onShow: () => onHidden.forEach((id) => toggleHidden(id)),
            }
          : undefined
      }
      onAsk={() => {
        askAgent(attachments)
        dismiss()
      }}
    />
  )
}

/**
 * What is selected and what can be done with it, floating at the top centre
 * of the map (Figma SelectionBar, `14:1519`): the count, then Ask. The
 * owner (2026-12-13) took out where they are, their length, Clear (Esc or
 * a click on empty map clears) and the Change menu (changes to several
 * sections are made in Details' set view), and made Ask the primary
 * button. A selected section on a hidden pipeline is still drawn blue, and
 * the bar says so with Show.
 */
export function SelectionBar({
  sections,
  rule = "",
  hidden,
  onAsk,
}: {
  /** "3 sections". */
  sections: string
  /** The chat's rule, while the chat made the selection. */
  rule?: string
  /** Some are on a hidden pipeline: what to say, and how to show them. */
  hidden?: { label: string; onShow: () => void }
  onAsk: () => void
}) {
  return (
    <div
      role="group"
      aria-label="Selection"
      data-tour="ask-agent"
      className="absolute top-3 left-1/2 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-xl border bg-background py-1 pr-1.5 pl-3 whitespace-nowrap shadow-float"
    >
      <p role="status" className="flex min-w-0 items-center gap-2">
        <span className="type-label-strong text-strong-foreground">
          {`${sections} selected`}
        </span>
        {rule && (
          <>
            {" "}
            <span className="truncate type-label text-muted-foreground">
              {rule}
            </span>
          </>
        )}
      </p>
      {hidden && (
        <span className="flex items-center gap-1 type-label text-muted-foreground">
          {hidden.label}
          <Button variant="ghost" size="sm" onClick={hidden.onShow}>
            Show
          </Button>
        </span>
      )}
      <Button
        size="sm"
        aria-label={`Ask the Agent about ${sections}`}
        onClick={onAsk}
      >
        <Icon name="ask" />
        Ask
      </Button>
    </div>
  )
}
