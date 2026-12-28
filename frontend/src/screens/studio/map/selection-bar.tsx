import { AgentIcon } from "@/components/agent-icon"
import { IconButton } from "@/components/icon-button"
import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { formatCount, plural } from "@/data/derive"
import { cn } from "@/lib/utils"

import { useAskAboutSelection, useSelectionAttachments } from "../add-to-agent"
import { useHelp } from "../help/help-store"
import { HELP_STEPS } from "../help/steps"
import { useStudioData } from "../studio-data"
import { agentBarShown, useStudio, type StudioState } from "../studio-store"
import { boundsOf } from "../view-change"
import {
  MAP_BAR_ARRIVE,
  MAP_GAP,
  MAP_SURFACE,
  releaseAfterPointer,
} from "./map-control"

/**
 * The SelectionBar while anything is selected, one section or several,
 * whatever made the selection (a click, a lasso, a click with Shift, a
 * group's box, the chat, a link), until the person puts it away; a new
 * selection brings it back (the owner, 2026-12-14: one section has no card
 * since a click opens Details, so the menu is there after one too). The
 * Help tour shows it too, on the step that explains it.
 */
export function AgentBar({
  onEditGeometry,
}: {
  /** Edits the one section's geometry, where its map can be shown. */
  onEditGeometry?: () => void
}) {
  const selected = useStudio((s) => s.selection)
  const offered = useStudio(agentBarShown)
  const touring = useHelp(
    (s) => s.step !== null && HELP_STEPS[s.step].id === "agent"
  )
  const shown = offered || (touring && selected.size > 0)
  return shown ? <AgentBarShown onEditGeometry={onEditGeometry} /> : null
}

/**
 * The rule that made the selection, while it is the one the chat made: once
 * the person changes the selection the bar is back to the plain count.
 */
export const chatRule = (
  s: Pick<StudioState, "chatView" | "selection">
): string => (s.chatView?.selection === s.selection ? s.chatView.rule : "")

function AgentBarShown({ onEditGeometry }: { onEditGeometry?: () => void }) {
  const { network } = useStudioData()
  const selection = useStudio((s) => s.selection)
  const hidden = useStudio((s) => s.hiddenPipelines)
  const toggleHidden = useStudio((s) => s.toggleHidden)
  const dismiss = useStudio((s) => s.dismissAgentBar)
  const select = useStudio((s) => s.select)
  const requestFit = useStudio((s) => s.requestFit)
  const attachments = useSelectionAttachments()
  const askAgent = useAskAboutSelection()
  const rule = useStudio(chatRule)
  const sections = network.sections.filter((s) => selection.has(s.id))
  const onHidden = [
    ...new Set(
      sections.flatMap((s) =>
        s.pipelineId !== null && hidden.has(s.pipelineId) ? [s.pipelineId] : []
      )
    ),
  ]
  const onAHidden = (s: (typeof sections)[number]) =>
    s.pipelineId !== null && hidden.has(s.pipelineId)
  const hiddenCount = sections.filter(onAHidden).length
  return (
    <SelectionBar
      count={sections.length}
      rule={rule}
      hidden={
        hiddenCount > 0
          ? {
              count: hiddenCount,
              onShow: () => onHidden.forEach((id) => toggleHidden(id)),
            }
          : undefined
      }
      onAsk={() => {
        askAgent(attachments)
        dismiss()
      }}
      onShowOnMap={() =>
        requestFit(
          boundsOf(
            sections.map((s) => s.id),
            new Map(sections.map((s) => [s.id, s]))
          )
        )
      }
      onSelectShown={
        hiddenCount > 0
          ? () => select(sections.filter((s) => !onAHidden(s)).map((s) => s.id))
          : undefined
      }
      onEditGeometry={onEditGeometry}
      onClear={() => select([])}
    />
  )
}

/**
 * What is selected and what can be done with it, floating at the top centre
 * of the map as one pill (the owner, 2026-12-14). Kept simple, so it reads the
 * same for any network (the owner, 2026-12-14): the selection's menu, "3
 * selected", a thin rule and Ask with the sparkle; nothing else. The chat's
 * rule is the count's tooltip and part of what is read out. The menu holds
 * Show on map, "Show 2 hidden" and Select only what shows (while some are on
 * a hidden line, still drawn blue), Edit geometry (for one section whose map
 * can be shown), and Clear selection; the owner
 * (2026-12-13) took Clear off the bar as a button. It is one of the map's
 * controls (`map-control.ts`): the ToolBar's surface, padding and gap, so the
 * two are the same height; the menu is the ToolBar's tool and chevron; the
 * rule and Ask are 30 high.
 */
export function SelectionBar({
  count,
  rule = "",
  hidden,
  onAsk,
  onShowOnMap,
  onSelectShown,
  onEditGeometry,
  onClear,
}: {
  /** How many sections are selected. */
  count: number
  /** The chat's rule, while the chat made the selection. */
  rule?: string
  /** How many are on a hidden line, and how to show them. */
  hidden?: { count: number; onShow: () => void }
  onAsk: () => void
  /** Moves the map to the selection. */
  onShowOnMap: () => void
  /** Keeps only the sections the map shows; none when all show. */
  onSelectShown?: () => void
  /** Edits the one section's geometry; none when it cannot be. */
  onEditGeometry?: () => void
  /** Clears the selection, as a click on empty map does. */
  onClear: () => void
}) {
  const selected = (
    <span className="type-body-strong text-strong-foreground">
      {`${formatCount(count)} selected`}
    </span>
  )
  return (
    // The space between the map's left inset and the column of tiles at its
    // top right (12, then a 30 tile and 12 more): the pill is centred in it
    // and never runs under a tile.
    <div className="pointer-events-none absolute top-3 right-13.5 left-3 flex justify-center">
      <div data-glide className="flex max-w-full min-w-0">
        <div
          role="group"
          aria-label="Selection"
          data-tour="ask-agent"
          className={cn(
            MAP_SURFACE,
            MAP_GAP,
            MAP_BAR_ARRIVE,
            "pointer-events-auto flex max-w-full min-w-0 items-center p-1 whitespace-nowrap"
          )}
        >
          <DropdownMenu>
            {/* The ToolBar's tool and chevron as one press: the 30 square with
            its 18 icon, then the chevron 2 after it. */}
            <DropdownMenuTrigger
              render={
                <IconButton
                  label="Selection menu"
                  onClick={releaseAfterPointer}
                  className="h-7.5! w-auto! gap-0.5 rounded-lg p-0 pr-0.5 text-foreground"
                />
              }
            >
              <span className="flex size-7.5 items-center justify-center">
                <Icon name="tool-select" className="size-4.5" />
              </span>
              <Icon name="chevron-down" className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="min-w-44"
              // Closed with the mouse, the focus goes back with no ring, as every
              // map control gives its focus back; from the keyboard it returns.
              finalFocus={(closeType) => closeType === "keyboard"}
            >
              <DropdownMenuItem onClick={onShowOnMap}>
                Show on map
              </DropdownMenuItem>
              {hidden && (
                <DropdownMenuItem onClick={hidden.onShow}>
                  {`Show ${formatCount(hidden.count)} hidden`}
                </DropdownMenuItem>
              )}
              {onSelectShown && (
                <DropdownMenuItem onClick={onSelectShown}>
                  Select only what shows
                </DropdownMenuItem>
              )}
              {onEditGeometry && (
                <DropdownMenuItem onClick={onEditGeometry}>
                  Edit geometry
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onClear}>
                Clear selection
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <p role="status" className="min-w-0 truncate px-1.5">
            {rule ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <span
                      tabIndex={0}
                      className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  }
                >
                  {selected}
                  <span className="sr-only">{` ${rule}`}</span>
                </TooltipTrigger>
                <TooltipContent className="max-w-80">{rule}</TooltipContent>
              </Tooltip>
            ) : (
              selected
            )}
          </p>
          <Separator
            orientation="vertical"
            className="h-7.5! shrink-0 self-center"
          />
          <Button
            aria-label={`Ask the Agent about ${plural(count, "section")}`}
            onClick={onAsk}
            className="h-7.5! shrink-0 rounded-lg"
          >
            <AgentIcon data-icon="inline-start" />
            Ask
          </Button>
        </div>
      </div>
    </div>
  )
}
