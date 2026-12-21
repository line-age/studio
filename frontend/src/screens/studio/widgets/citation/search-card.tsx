import { useState } from "react"

import { Icon } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"

import { CardFrame, CardHeading } from "./card-frame"

/** Where a search looks, in order: our journals (free), then the web (paid). */
export type SearchPlace = {
  name: string
  /** Before it runs: "Free", "Paid". */
  cost?: string
  /** Before it runs, what it will search; after, how it went. */
  note: string
  /** While and after: "81 passages", "source 3 of 12". */
  count?: string
  /** While it runs: its latest lines, the running one last. */
  lines?: string[]
  /** While and after: how far it got, as the mark before its name. */
  state?: "done" | "running" | "waiting"
}

/** A place's mark (Figma `132:774`): a tick done, a purple dot running, a ring waiting. */
function PlaceMark({ state }: { state: SearchPlace["state"] }) {
  if (!state) return null
  return state === "done" ? (
    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground">
      <Icon name="check" className="size-2.5" />
    </span>
  ) : (
    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-border">
      {state === "running" ? (
        <span className="size-2 rounded-full bg-agent-working" />
      ) : null}
    </span>
  )
}

/** What the search starts from, each with where it came from. */
export type Given = { label: string; values: string[]; note: string }

type SearchState =
  "request" | "searching" | "done" | "nothing" | "stopped" | "failed"

const TITLE: Record<SearchState, (fact: string) => string> = {
  request: (f) => `Find a source: ${f}`,
  searching: (f) => `Finding a source: ${f}`,
  done: (f) => `Found a source: ${f}`,
  nothing: (f) => `No source found: ${f}`,
  stopped: (f) => `Search stopped: ${f}`,
  failed: (f) => `Search failed: ${f}`,
}

/**
 * The citation search card (Figma `132:437`, `132:774`): one card carries a
 * search for one fact of one section from the request to the end. Nothing
 * runs until Search; while it runs the card is the place to watch it; once
 * it ends it says what was searched, so "nothing" can be trusted. What it
 * finds comes back as source cards. A way on never searches by itself: each
 * opens a new request.
 */
export function SearchCard({
  state,
  fact,
  section,
  code,
  value,
  given,
  givenLine,
  places,
  status,
  summary,
  note,
  ways,
  stopAfterJournals,
  allSteps,
  onSearch,
  onNotNow,
  onStop,
  onWay,
  onStopAfterJournals,
  searchDisabled = false,
  notNowDisabled = false,
  blocked,
  onChangeTowns,
  onSearchAgain,
}: {
  state: SearchState
  /** The fact looked for: "Owner". */
  fact: string
  /** "Pell Creek to Orrin". */
  section: string
  /** "GS-0413". */
  code: string
  /** What store holds now; null is Unknown. */
  value: string | null
  /** Before it runs, in full. */
  given: Given[]
  /** Once it runs, what was given in one line: "1947 to 1950 · 3 towns". */
  givenLine?: string
  places: SearchPlace[]
  /** The word on the right: "Waits for you", "1:12", "2 sources · 1 lead". */
  status: string
  /** Done: the one line under the places. */
  summary?: string
  /** The line at the foot. */
  note: string
  /** Nothing found, stopped, failed: the ways on, each a new request. */
  ways?: string[]
  /** Not decided by the owner: stop after the journals if they answer. */
  stopAfterJournals?: boolean
  /** While running: how many steps "Show all" opens. */
  allSteps?: number
  onSearch?: () => void
  onNotNow?: () => void
  onStop?: () => void
  onWay?: (way: string) => void
  onStopAfterJournals?: (on: boolean) => void
  /** Search is off: nothing to search by yet, or the Agent is busy. */
  searchDisabled?: boolean
  /** Not now is off while the Agent is busy. */
  notNowDisabled?: boolean
  /** Why Search is off, said under what is given. */
  blocked?: string
  /** Puts the towns in the message box for the person to change. */
  onChangeTowns?: () => void
  /** Done: a new request for the same search, at the foot. */
  onSearchAgain?: () => void
}) {
  const [showAll, setShowAll] = useState(false)
  const request = state === "request"
  return (
    <CardFrame
      icon="search"
      title={TITLE[state](fact)}
      status={
        request ? (
          <Badge variant="ai">{status}</Badge>
        ) : state === "done" ? (
          <Badge variant="cited">{status}</Badge>
        ) : (
          status
        )
      }
      footNote={note}
      foot={
        request ? (
          <>
            <Button
              size="sm"
              variant="ghost"
              disabled={notNowDisabled}
              onClick={onNotNow}
            >
              Not now
            </Button>
            <Button size="sm" disabled={searchDisabled} onClick={onSearch}>
              Search
            </Button>
          </>
        ) : state === "searching" ? (
          <Button size="sm" variant="outline" onClick={onStop}>
            Stop
          </Button>
        ) : state === "done" && onSearchAgain ? (
          <Button size="sm" variant="outline" onClick={onSearchAgain}>
            Search again
          </Button>
        ) : null
      }
    >
      <div className="flex flex-col">
        <p className="type-label-strong text-strong-foreground">{section}</p>
        <p className="flex items-baseline gap-1 type-micro text-muted-foreground">
          {request ? (
            <>
              {code} · {fact} is{" "}
              {value === null ? (
                <StatusWord kind="unknown" className="type-micro" />
              ) : (
                <span className="text-foreground">{value}</span>
              )}
            </>
          ) : (
            givenLine
          )}
        </p>
      </div>

      {request ? (
        <>
          <div className="flex flex-col gap-2">
            <CardHeading>Given</CardHeading>
            <dl className="flex flex-col gap-2">
              {given.map((g) => (
                <div key={g.label} className="flex gap-2">
                  <dt className="w-16 shrink-0 type-label text-muted-foreground">
                    {g.label}
                  </dt>
                  <dd className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap gap-1">
                      {g.values.map((v) => (
                        <span
                          key={v}
                          className="rounded-sm bg-input px-1.5 py-0.5 type-label text-foreground"
                        >
                          {v}
                        </span>
                      ))}
                    </span>
                    <span className="type-micro text-muted-foreground">
                      {g.note}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            {blocked ? (
              <p className="type-label text-muted-foreground">{blocked}</p>
            ) : null}
            {onChangeTowns ? (
              <Button
                size="sm"
                variant="ghost"
                className="self-start"
                onClick={onChangeTowns}
              >
                Change towns
              </Button>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <CardHeading>Where, in this order</CardHeading>
            <ol className="flex flex-col gap-2">
              {places.map((p, i) => (
                <li key={p.name} className="flex gap-2">
                  <span className="flex size-4 shrink-0 items-center justify-center rounded-full border border-border type-micro-strong text-muted-foreground">
                    {i + 1}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-2 type-label">
                      <span className="flex-1 type-label-strong text-strong-foreground">
                        {p.name}
                      </span>
                      {p.cost ? (
                        <Badge variant="secondary">{p.cost}</Badge>
                      ) : null}
                    </span>
                    <span className="type-micro text-muted-foreground">
                      {p.note}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            {stopAfterJournals !== undefined ? (
              <label className="flex items-center gap-2 type-label text-foreground">
                <span className="flex-1">
                  Stop after the journals if they answer
                </span>
                <Switch
                  checked={stopAfterJournals}
                  onCheckedChange={(on) => onStopAfterJournals?.(on)}
                />
              </label>
            ) : null}
          </div>
        </>
      ) : (
        <ol className="flex flex-col gap-2">
          {places.map((p) => (
            <li key={p.name} className="flex gap-2">
              <PlaceMark state={p.state} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-baseline gap-2 type-label">
                  <span className="type-label-strong text-strong-foreground">
                    {p.name}
                  </span>
                  <span className="flex-1" />
                  {p.count ? (
                    <span className="text-muted-foreground tabular-nums">
                      {p.count}
                    </span>
                  ) : null}
                </span>
                <span className="type-micro text-muted-foreground">
                  {p.note}
                </span>
                {p.lines?.length ? (
                  <ul className="mt-1 flex flex-col gap-0.5 border-l-2 border-border-subtle pl-2">
                    {(showAll ? p.lines : p.lines.slice(-3)).map(
                      (line, i, shown) => (
                        <li
                          key={`${line}-${i}`}
                          className={
                            state === "searching" && i === shown.length - 1
                              ? "type-micro text-agent-working motion-safe:animate-pulse"
                              : "type-micro text-muted-foreground"
                          }
                        >
                          {line}
                        </li>
                      )
                    )}
                  </ul>
                ) : null}
              </span>
            </li>
          ))}
          {allSteps && !showAll ? (
            <li>
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                Show all {allSteps} steps
              </button>
            </li>
          ) : null}
        </ol>
      )}

      {summary ? <p className="type-label text-foreground">{summary}</p> : null}

      {ways?.length ? (
        <div className="flex flex-col gap-1.5">
          <CardHeading>Ways on</CardHeading>
          <div className="flex flex-wrap gap-1.5">
            {ways.map((way) => (
              <Button
                key={way}
                size="sm"
                variant="outline"
                onClick={() => onWay?.(way)}
              >
                {way}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </CardFrame>
  )
}
