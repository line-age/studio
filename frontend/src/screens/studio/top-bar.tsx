import { AgentIcon } from "@/components/agent-icon"
import { AppMarkTile } from "@/components/app-mark-tile"
import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { wordsOf } from "@/data/network-words"
import { cn } from "@/lib/utils"

import { AccountMenu } from "./account/account-menu"
import { HELP_BUTTON_ID } from "./help/help-store"

/*
 * The dark bar across the top (Figma TopBar, `4:97`): the app's tile, the
 * Agent button, the network in force, then who is using Studio (the
 * Avatar, on every data source) and Help. The
 * trail is on the bar above the map, the only trail on the screen. Help is a
 * menu (the owner, 2026-11-13): take the tour, ask the Agent, or read the
 * help topics.
 */

/** What the Help menu offers. */
interface HelpActions {
  /** Runs the tour from the start. */
  tour: () => void
  /** Opens the Agent with the cursor in the message box. */
  ask: () => void
  /** Opens the help topics and the words. */
  topics: () => void
}

/** The network on screen and the ones a person can switch to. */
interface NetworkChoice {
  /** The network on screen, by store's key. */
  current: string
  /** Every network that has sections, by key. Empty: only the one on screen. */
  offered: readonly string[]
  onPick: (key: string) => void
  /** Shown, but not to be used: while loading, or in the middle of a change. */
  disabled?: boolean
}

/** The Agent button: opens and closes the Agent at the far left. */
interface AgentToggle {
  open: boolean
  onToggle: () => void
  /** The Agent is reading or searching. */
  busy?: boolean
  /** Something waits for the person in the Agent. */
  waiting?: boolean
}

const nameOf = (key: string) => wordsOf({ network: key }).name

/**
 * The network in force (Figma NetworkSelect, `4:70`). It always names the
 * network; it lists only networks that have sections, so with one it opens
 * to that one, ticked.
 */
function NetworkSelect({ current, offered, onPick, disabled }: NetworkChoice) {
  const keys = offered.includes(current) ? offered : [current, ...offered]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={`Network: ${nameOf(current)}`}
        className="flex h-7 items-center gap-1.5 rounded-md px-1.5 type-body-strong whitespace-nowrap text-topbar-foreground outline-none hover:bg-topbar-hover focus-visible:ring-2 focus-visible:ring-ring active:bg-topbar-pressed disabled:opacity-70"
      >
        {nameOf(current)}
        <Icon name="chevron-down" className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Network</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={current} onValueChange={onPick}>
            {keys.map((key) => (
              <DropdownMenuRadioItem key={key} value={key} closeOnClick>
                {nameOf(key)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The Agent button (Figma AgentButton, `4:65`): the sparkle and "Agent". It
 * is pressed while the Agent is open; closed, the sparkle twinkles while the
 * Agent works. Its dot says something waits there.
 */
function AgentButton({ open, onToggle, busy, waiting }: AgentToggle) {
  return (
    <button
      type="button"
      aria-label={waiting ? "Agent, waiting for you" : "Agent"}
      aria-pressed={open}
      aria-busy={busy}
      data-tour="agent"
      onClick={onToggle}
      className={cn(
        "relative flex h-6 shrink-0 items-center gap-1.5 rounded-lg border pr-3 pl-1.75 type-body-strong text-topbar-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
        open
          ? "border-primary bg-dark-raised"
          : "border-transparent hover:bg-topbar-hover active:bg-topbar-pressed"
      )}
    >
      <AgentIcon
        state={busy && !open ? "working" : "still"}
        className="size-3.75"
      />
      Agent
      {waiting && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-state-ai"
        />
      )}
    </button>
  )
}

export function TopBar({
  networkName,
  networks,
  agent,
  help,
  loading = false,
}: {
  networkName?: string
  /** The network is being read: the mark moves until it is. */
  loading?: boolean
  /** The network select. Without it the bar names no network. */
  networks?: NetworkChoice
  /** The Agent button. Without it, while the screen loads, none shows. */
  agent?: AgentToggle
  /** What Help offers. Without it the button is shown and does nothing. */
  help?: HelpActions
}) {
  return (
    <header className="flex h-topbar shrink-0 items-center gap-2 bg-topbar px-3 text-topbar-foreground">
      <a
        href="#map"
        className="sr-only rounded-lg bg-background px-2.5 py-1.5 type-ui-sm-medium text-foreground focus-visible:not-sr-only focus-visible:absolute focus-visible:top-1 focus-visible:left-1 focus-visible:z-50"
      >
        Skip to the map
      </a>
      <h1 className="sr-only">
        Lineage Studio{networkName ? `: ${networkName}` : ""}
      </h1>
      <AppMarkTile state={loading ? "thinking" : "still"} />
      {agent && <AgentButton {...agent} />}
      {networks && (
        <>
          <span
            aria-hidden="true"
            className="h-full w-0.5 shrink-0 bg-dark-raised"
          />
          <NetworkSelect {...networks} />
        </>
      )}
      <span className="flex-1" />
      {/* One area of the Help tour. */}
      <div data-tour="help" className="flex items-center">
        {help ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <IconButton
                  id={HELP_BUTTON_ID}
                  label="Help"
                  className="text-topbar-foreground hover:bg-topbar-hover hover:text-topbar-foreground aria-expanded:bg-topbar-pressed aria-expanded:text-topbar-foreground"
                />
              }
            >
              <Icon name="help" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <DropdownMenuItem onClick={help.tour}>
                <Icon name="tour" />
                Take the tour
              </DropdownMenuItem>
              <DropdownMenuItem onClick={help.ask}>
                <Icon name="ask" />
                Ask
              </DropdownMenuItem>
              <DropdownMenuItem onClick={help.topics}>
                <Icon name="help" />
                Help topics
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <IconButton
            id={HELP_BUTTON_ID}
            label="Help"
            className="text-topbar-foreground hover:bg-topbar-hover hover:text-topbar-foreground aria-expanded:bg-topbar-pressed aria-expanded:text-topbar-foreground"
          >
            <Icon name="help" />
          </IconButton>
        )}
      </div>
      {/* Who is using Studio, at the far right (the owner, 2026-12-13). */}
      <AccountMenu />
    </header>
  )
}
