import { Fragment } from "react"

import { Icon } from "@/components/icons/icon"
import { TopbarButton } from "@/components/topbar-button"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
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
 * The dark bar across the top: the app name, the network in force (a select:
 * NetworkSelect), where the person is, and Help. Settings is gone: nothing a person sets may change what others see. The menu, Undo, Redo, Export and "Review changes" are in the
 * design but hidden until there is something behind them (the owner,
 * 2026-11-13; this replaces showing them as designed). Each comes back with
 * its feature. Help is a menu (the owner, 2026-11-13): take the tour, ask
 * the Agent, or read the help topics. Stock shadcn, not in Figma yet. Last on
 * the right, who is signed in and Sign out (AccountMenu, Figma section 19).
 */

/** What the Help menu offers. */
export interface HelpActions {
  /** Runs the tour from the start. */
  tour: () => void
  /** Opens the Agent with the cursor in the message box. */
  ask: () => void
  /** Opens the help topics and the words. */
  topics: () => void
}
export interface Crumb {
  label: string
  /** Goes back to this level. The last crumb is where the person is. */
  onClick?: () => void
}

/** The network on screen and the ones a person can switch to. */
export interface NetworkChoice {
  /** The network on screen, by store's key. */
  current: string
  /** Every network that has sections, by key. Empty: only the one on screen. */
  offered: readonly string[]
  onPick: (key: string) => void
  /** Shown, but not to be used: while loading, or in the middle of a change. */
  disabled?: boolean
}

const nameOf = (key: string) => wordsOf({ network: key }).name

/**
 * The network in force, as a select beside the app's name (Figma section 31,
 * `587:24984`). It always names the network; it lists only networks that
 * have sections, so with one it opens to that one, ticked.
 */
function NetworkSelect({
  current,
  offered,
  onPick,
  disabled,
  here,
}: NetworkChoice & {
  /** Nothing is selected under it: the network is where the person is. */
  here: boolean
}) {
  const keys = offered.includes(current) ? offered : [current, ...offered]
  return (
    <DropdownMenu>
      {/* One step of the trail, drawn as the others: bright where the person
          is, dimmed once something under it is selected. */}
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={`Network: ${nameOf(current)}`}
        className={cn(
          "-mx-1.5 inline-flex h-7 items-center gap-1 rounded-md pr-1 pl-1.5 whitespace-nowrap transition-[opacity,background-color] duration-100 outline-none hover:bg-topbar-hover hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring data-popup-open:bg-topbar-hover data-popup-open:opacity-100",
          !here && "opacity-70",
          disabled && "pointer-events-none"
        )}
      >
        {nameOf(current)}
        <Icon name="chevron-down" className="size-3 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Network</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={current} onValueChange={onPick}>
            {keys.map((key) => (
              <DropdownMenuRadioItem key={key} value={key}>
                {nameOf(key)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function TopBar({
  networkName,
  networks,
  trail = [],
  onRoot,
  help,
}: {
  networkName?: string
  /** The network select. Without it the bar names no network. */
  networks?: NetworkChoice
  /** The selected pipeline, then the selected section. */
  trail?: Crumb[]
  /** Clears the selection: what the app name does when there is a trail. */
  onRoot?: () => void
  /** What Help offers. Without it the button is shown and does nothing. */
  help?: HelpActions
}) {
  return (
    <header className="flex h-topbar shrink-0 items-center justify-between bg-topbar px-3 text-topbar-foreground">
      <a
        href="#map"
        className="sr-only rounded-lg bg-background px-2.5 py-1.5 type-ui-sm-medium text-foreground focus-visible:not-sr-only focus-visible:absolute focus-visible:top-1 focus-visible:left-1 focus-visible:z-50"
      >
        Skip to the map
      </a>
      <h1 className="sr-only">
        Lineage Studio{networkName ? `: ${networkName}` : ""}
      </h1>
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Icon name="section" />
        </span>
        <Breadcrumb className="min-w-0 px-2">
          <BreadcrumbList className="flex-nowrap type-ui-sm text-topbar-foreground">
            {/* With something selected, the app name steps back to nothing. */}
            <BreadcrumbItem>
              {trail.length > 0 && onRoot ? (
                <button
                  type="button"
                  onClick={onRoot}
                  className="rounded-sm whitespace-nowrap opacity-70 transition-opacity duration-100 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
                >
                  Lineage Studio
                </button>
              ) : (
                // With a network named after it, the app's name is the step
                // before where the person is.
                <BreadcrumbPage
                  className={cn(
                    "whitespace-nowrap text-topbar-foreground",
                    networks && "opacity-70"
                  )}
                >
                  Lineage Studio
                </BreadcrumbPage>
              )}
            </BreadcrumbItem>
            {networks && (
              <>
                <BreadcrumbSeparator className="text-topbar-foreground opacity-50">
                  <Icon name="chevron-right" className="size-3.5" />
                </BreadcrumbSeparator>
                <BreadcrumbItem>
                  <NetworkSelect {...networks} here={trail.length === 0} />
                </BreadcrumbItem>
              </>
            )}
            {trail.map((crumb, i) => {
              const last = i === trail.length - 1
              return (
                <Fragment key={i}>
                  <BreadcrumbSeparator className="text-topbar-foreground opacity-50">
                    <Icon name="chevron-right" className="size-3.5" />
                  </BreadcrumbSeparator>
                  <BreadcrumbItem className="min-w-0">
                    {last || !crumb.onClick ? (
                      <BreadcrumbPage className="truncate text-topbar-foreground">
                        {crumb.label}
                      </BreadcrumbPage>
                    ) : (
                      <button
                        type="button"
                        onClick={crumb.onClick}
                        className="truncate rounded-sm opacity-70 transition-opacity duration-100 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
                      >
                        {crumb.label}
                      </button>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              )
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {/* One area of the Help tour. */}
        <div data-tour="settings" className="flex items-center gap-0.5">
          {help ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<TopbarButton id={HELP_BUTTON_ID} />}
              >
                Help
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                <DropdownMenuItem onClick={help.tour}>
                  <Icon name="tour" />
                  Take the tour
                </DropdownMenuItem>
                <DropdownMenuItem onClick={help.ask}>
                  <Icon name="ask" />
                  Ask the Agent
                </DropdownMenuItem>
                <DropdownMenuItem onClick={help.topics}>
                  <Icon name="help" />
                  Help topics
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <TopbarButton id={HELP_BUTTON_ID}>Help</TopbarButton>
          )}
        </div>
        <AccountMenu />
      </div>
    </header>
  )
}
