import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { formatCount, lengthKm, plural } from "@/data/derive"
import { formatLength } from "@/data/section-facts"

import { useAskAgent, useSelectionAttachments } from "../add-to-agent"
import { useHelp } from "../help/help-store"
import { HELP_STEPS } from "../help/steps"
import { useSectionChanges, type MenuChange } from "../pipeline-actions"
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

/** The bar's words: what is selected, and the rule that selected it. */
export const barLabel = (size: string, rule: string): string =>
  rule ? `${size} · ${rule}` : size

function AgentBarShown() {
  const w = useWords()
  const { network } = useStudioData()
  const selection = useStudio((s) => s.selection)
  const hidden = useStudio((s) => s.hiddenPipelines)
  const toggleHidden = useStudio((s) => s.toggleHidden)
  const select = useStudio((s) => s.select)
  const setClicked = useStudio((s) => s.setClicked)
  const dismiss = useStudio((s) => s.dismissAgentBar)
  const attachments = useSelectionAttachments()
  const askAgent = useAskAgent()
  const rule = useStudio(chatRule)
  const edit = useStudio((s) => s.edit)
  const changesOf = useSectionChanges()
  const ids = [...selection]
  // A change waits in the Agent as a row (no windows): Edit selected last.
  const changes: MenuChange[] = [
    ...changesOf(ids),
    {
      label: `Edit selected (${ids.length})`,
      onSelect: () => edit({ kind: "edit-sections", sectionIds: ids }),
    },
  ]
  const sections = network.sections.filter((s) => selection.has(s.id))
  const pipelines = new Set(
    sections.flatMap((s) => (s.pipelineId ? [s.pipelineId] : []))
  )
  const km = sections.reduce((sum, s) => sum + lengthKm(s), 0)
  const where =
    pipelines.size === 0
      ? `in no ${w.line}`
      : pipelines.size === 1 && sections.every((s) => s.pipelineId)
        ? `in one ${w.line}`
        : `across ${plural(pipelines.size, w.line, w.lines)}`
  const onHidden = [...pipelines].filter((id) => hidden.has(id))
  const hiddenCount = sections.filter(
    (s) => s.pipelineId !== null && hidden.has(s.pipelineId)
  ).length
  return (
    <SelectionBar
      count={`${plural(sections.length, "section")} selected`}
      meta={barLabel(`${where} · ${formatLength(km)}`, rule)}
      changes={changes}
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
      onClear={() => {
        select([])
        setClicked(null)
      }}
    />
  )
}

/**
 * What is selected and what can be done with it, floating at the top centre
 * of the map (Figma SelectionBar, `14:1519`): the count, where they are and
 * how long, then Change, Ask the Agent and Clear. A change opens a waiting
 * row in the Agent, never a window. A selected section on a hidden
 * pipeline is still drawn blue, and the bar says so with Show.
 */
export function SelectionBar({
  count,
  meta,
  hidden,
  changes = [],
  onAsk,
  onClear,
}: {
  /** "3 sections selected". */
  count: string
  /** "across 2 pipelines · 61 km", then the chat's rule when it made it. */
  meta: string
  /** Some are on a hidden pipeline: what to say, and how to show them. */
  hidden?: { label: string; onShow: () => void }
  /** Make pipeline, Add to or Move to a pipeline, Edit selected. */
  changes?: readonly MenuChange[]
  onAsk: () => void
  /** Empties the selection. */
  onClear: () => void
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
          {count}
        </span>{" "}
        <span className="truncate type-label text-muted-foreground">
          {meta}
        </span>
      </p>
      {hidden && (
        <span className="flex items-center gap-1 type-label text-muted-foreground">
          {hidden.label}
          <Button variant="ghost" size="sm" onClick={hidden.onShow}>
            Show
          </Button>
        </span>
      )}
      <div aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />
      {changes.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button size="sm" variant="ghost" />}
            aria-label="Change the selection"
          >
            Change
            <Icon name="chevron-down" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuGroup>
              {changes.map((change) => (
                <DropdownMenuItem key={change.label} onClick={change.onSelect}>
                  {change.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button variant="ghost" size="sm" onClick={onAsk}>
        <Icon name="ask" />
        Ask the Agent
      </Button>
      <Button variant="ghost" size="sm" onClick={onClear}>
        Clear
      </Button>
    </div>
  )
}
