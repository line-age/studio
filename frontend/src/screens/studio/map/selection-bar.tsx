import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { sectionLabel, selectionSize } from "@/data/derive"

import { useAskAgent, useSelectionAttachments } from "../add-to-agent"
import { useHelp } from "../help/help-store"
import { HELP_STEPS } from "../help/steps"
import { useSectionChanges, type MenuChange } from "../pipeline-actions"
import { useSelectionGroups } from "../studio-data"
import { agentBarShown, useStudio, type StudioState } from "../studio-store"
import { useWords } from "../words-context"

/**
 * The SelectionBar for the selection, whatever made it (the map, the list, a
 * link, the chat), until the person puts it away; a new selection brings it
 * back. The Help tour shows it too, on the step that
 * explains it.
 */
export function AgentBar() {
  const selected = useStudio((s) => s.selection)
  const offered = useStudio(agentBarShown)
  const touring = useHelp(
    (s) => s.step !== null && HELP_STEPS[s.step].id === "agent"
  )
  const shown = offered || (touring && selected.size > 0)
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
  const dismiss = useStudio((s) => s.dismissAgentBar)
  const groups = useSelectionGroups()
  const selection = useSelectionAttachments()
  const askAgent = useAskAgent()
  const rule = useStudio(chatRule)
  const selected = useStudio((s) => s.selection)
  const edit = useStudio((s) => s.edit)
  const changesOf = useSectionChanges()
  const ids = [...selected]
  // A change waits in the Agent as a row (no windows): Edit selected last.
  const changes: MenuChange[] =
    ids.length === 0
      ? []
      : [
          ...changesOf(ids),
          {
            label: ids.length === 1 ? "Edit" : `Edit selected (${ids.length})`,
            onSelect: () => edit({ kind: "edit-sections", sectionIds: ids }),
          },
        ]
  const size =
    // One section goes by its name.
    groups.length === 1 && groups[0].sections.length === 1
      ? sectionLabel(groups[0].sections[0])
      : selectionSize(groups, w)
  return (
    <SelectionBar
      label={barLabel(size, rule)}
      changes={changes}
      onAsk={() => {
        askAgent(selection)
        dismiss()
      }}
    />
  )
}

/**
 * What was selected, the changes it can take, and the way to ask the Agent
 * about it. Sits at the top centre of the map. Figma: SelectionBar,
 * `172:553`. A change opens a waiting row in the Agent, never a window.
 */
export function SelectionBar({
  label,
  onAsk,
  changes = [],
}: {
  /** "14 sections in 3 pipelines". */
  label: string
  onAsk: () => void
  /** Make pipeline, Add to or Move to a pipeline, Edit selected. */
  changes?: readonly MenuChange[]
}) {
  return (
    <div
      role="group"
      aria-label="Selection"
      data-tour="ask-agent"
      className="absolute top-3 left-1/2 flex max-w-[calc(100%-9rem)] -translate-x-1/2 items-center gap-2.5 rounded-lg border bg-background py-1 pr-1 pl-2.5 whitespace-nowrap shadow-map-control"
    >
      <span className="truncate type-ui-xs text-muted-foreground" role="status">
        {label}
      </span>
      {changes.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button size="sm" variant="outline" />}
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
      <Button size="sm" onClick={onAsk}>
        <Icon name="ask" />
        Ask the Agent
      </Button>
    </div>
  )
}
