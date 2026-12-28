import { useState, type ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { JournalPage, JournalQuery } from "@/data/agent/answer"

import { CardFrame, CardHeading, LINK } from "./card-frame"
import { JournalPages } from "./journal-pages"
import { JournalQueries } from "./journal-queries"

/** Where a search looks: our journals, and nowhere else. */
export type SearchPlace = {
  /** Before it runs, what it will read; after, its counts. */
  note: string
  /** While it runs: its latest lines, the running one last. */
  lines?: string[]
  /** Once it ended: the pages it listed, best first. */
  pages?: readonly JournalPage[]
  /** Once it ended: every question it put to our journals, in order. */
  queries?: readonly JournalQuery[]
  /** While and after: how far it got, as the mark before its name. */
  state?: "done" | "running"
}

/** A place's mark (Figma `132:774`): a tick done, a purple dot running. */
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
  "request" | "searching" | "done" | "lead" | "nothing" | "stopped" | "failed"

const TITLE: Record<SearchState, (fact: string) => string> = {
  request: (f) => (f ? `Find a source: ${f}` : "Find a source"),
  searching: (f) => `Finding a source: ${f}`,
  done: (f) => `Found a source: ${f}`,
  lead: (f) => `Found a lead: ${f}`,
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
  verb = "is",
  section,
  code,
  value,
  terms,
  given,
  givenLine,
  place,
  status,
  results,
  actions,
  summary,
  note,
  ways,
  allSteps,
  onSearch,
  onNotNow,
  onStop,
  onWay,
  searchDisabled = false,
  notNowDisabled = false,
  onSearchAgain,
}: {
  state: SearchState
  /** The fact looked for, "Owner", or how many: "3 facts"; "" for none left. */
  fact: string
  /** "are" when several facts are looked for. */
  verb?: "is" | "are"
  /** "Pell Creek to Orrin". */
  section: string
  /** "GS-0413". */
  code: string
  /** What store holds now; null is Unknown. */
  value: string | null
  /** Before it runs: the facts, years and towns, for the person to change. */
  terms?: ReactNode
  /** Before it runs: what else it is given, not the person's to change. */
  given: Given[]
  /** Once it runs, what was given in one line: "1947 to 1950 · 3 towns". */
  givenLine?: string
  place: SearchPlace
  /** The word on the right: "Waits for you", "Searching", "2 passages". */
  status: string
  /** Done: what it found, a line per fact. */
  results?: ReactNode
  /** Done: the buttons for what it found, in place of Search again. */
  actions?: ReactNode
  /** Done: the one line under our journals. */
  summary?: string
  /** The line at the foot. */
  note?: string
  /** Nothing found, stopped, failed: the ways on, each a new request. */
  ways?: string[]
  /** While running: how many steps "Show all" opens. */
  allSteps?: number
  onSearch?: () => void
  onNotNow?: () => void
  onStop?: () => void
  onWay?: (way: string) => void
  /** Search is off: nothing to search by yet, or the Agent is busy. */
  searchDisabled?: boolean
  /** Not now is off while the Agent is busy. */
  notNowDisabled?: boolean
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
        ) : actions ? (
          actions
        ) : (state === "done" || state === "lead") && onSearchAgain ? (
          <Button size="sm" variant="outline" onClick={onSearchAgain}>
            Search again
          </Button>
        ) : null
      }
    >
      {request ? (
        <div className="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5">
          <Icon name="section-card" className="size-4 text-muted-foreground" />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="truncate type-label-strong text-strong-foreground">
              {section}
            </p>
            <p className="truncate type-micro text-muted-foreground">
              {code} · {fact ? `${fact} ${verb}` : "nothing is looked for"}
            </p>
          </div>
          {!fact ? null : value === null ? (
            <StatusWord kind="unknown" className="type-label" />
          ) : (
            <span className="type-label text-foreground">{value}</span>
          )}
        </div>
      ) : (
        <div className="flex flex-col">
          <p className="type-label-strong text-strong-foreground">{section}</p>
          <p className="type-micro text-muted-foreground">{givenLine}</p>
        </div>
      )}

      {results}

      {request ? (
        <>
          {terms}
          {given.length > 0 ? (
            <dl className="flex flex-col gap-2">
              {given.map((g) => (
                <div
                  key={`${g.label} ${g.values.join()}`}
                  className="flex gap-2"
                >
                  <dt className="w-16 shrink-0 type-label text-muted-foreground">
                    {g.label}
                  </dt>
                  <dd className="flex min-w-0 flex-1 flex-col">
                    <span className="type-label text-foreground">
                      {g.values.join(", ")}
                    </span>
                    <span className="type-micro text-muted-foreground">
                      {g.note}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="flex flex-col gap-2">
            <CardHeading>Where</CardHeading>
            <div className="flex flex-col">
              <span className="type-label-strong text-strong-foreground">
                Our journals
              </span>
              <span className="type-micro text-muted-foreground">
                {place.note}
              </span>
            </div>
          </div>
        </>
      ) : (
        <div className="flex gap-2">
          <PlaceMark state={place.state} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-col gap-0.5">
              <span className="type-label-strong text-strong-foreground">
                Our journals
              </span>
              {place.note ? (
                <span className="type-micro text-muted-foreground tabular-nums">
                  {place.note}
                </span>
              ) : null}
            </div>
            {place.lines?.length ? (
              <ul className="flex flex-col gap-0.5 border-l-2 border-border-subtle pl-2">
                {(showAll ? place.lines : place.lines.slice(-3)).map(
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
            {allSteps && !showAll ? (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className={`self-start ${LINK}`}
              >
                Show all {allSteps} steps
              </button>
            ) : null}
            {place.pages ? <JournalPages pages={place.pages} /> : null}
            {place.queries ? <JournalQueries queries={place.queries} /> : null}
          </div>
        </div>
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
