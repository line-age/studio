import { use, useState } from "react"

import { AppMark } from "@/components/app-mark"
import {
  DecisionCard,
  DecisionCardActions,
  DecisionCardDoubt,
  DecisionCardHead,
  DecisionCardLink,
  DecisionCardOutcome,
  DecisionCardPart,
  DecisionCardProgress,
  DecisionCardRow,
  DecisionCardRows,
} from "@/components/decision-card"
import { Button } from "@/components/ui/button"
import type { AgentStatement, SearchOffer } from "@/data/agent/answer"
import { sectionLabel } from "@/data/derive"

import { useStudioData } from "../studio-data"
import { useWords } from "../words-context"
import { AgentCards } from "./agent-cards"

/*
 * A search of our sources, offered before it runs (Figma section 29, board
 * A). It costs money and minutes, so only Search starts it; Not now and
 * Change towns spend nothing. Change towns puts a sentence in the message box
 * for the person to finish: towns may come only from their own words, store
 * or an earlier finding. While it runs, the same card shows cite's steps and
 * Stop; then it closes with what was read, and what was found follows it.
 */

/** What a search's card says it read: "1931 and 1932". */
export function yearsWords(years: readonly number[]): string {
  if (years.length === 0) return "Nearest the first map that shows it"
  const [from, to] = [years[0], years[years.length - 1]]
  if (from === to) return String(from)
  return to === from + 1 ? `${from} and ${to}` : `${from} to ${to}`
}

type YearsBasis = NonNullable<SearchOffer["years_basis"]>

/** Why a search reads its years, in a line under them. */
export function yearsNote(
  basis: YearsBasis | null | undefined,
  years: readonly number[]
): string | null {
  if (!basis) return null
  if (basis.kind === "maps")
    return `The ${basis.without} map does not show the line; the ${basis.first} map does. These are the years just before it, when a line is most often reported.`
  if (basis.kind === "asked") {
    const same =
      basis.asked[0] === years[0] && basis.asked.at(-1) === years.at(-1)
    return same
      ? "The years you gave."
      : `From the years you gave, those nearest the ${basis.first} map: one search reads at most two.`
  }
  return `No earlier map to count back from, so the years nearest the ${basis.first} map.`
}

/** What a search looks for, from the card's title: "The owner". */
function lookingFor(title: string): string | null {
  const what = title.replace(/^Search(ing|ed)? our sources for /, "")
  if (what === title) return null
  return what.charAt(0).toUpperCase() + what.slice(1)
}

/**
 * What cite is given, each input with where it came from (Figma section 32,
 * board C; the Network row, section 34 board B). Code chose them all; the
 * card says how.
 */
function SearchGiven({
  offer,
  title,
  section,
  started,
}: {
  offer: SearchOffer
  /** The card's title, which names what is looked for. */
  title: string
  /** The section as the card names it: "S-0142 · Harlow to Brecken". */
  section: string
  /** Whether the search has run: the heading says "was" for one that has. */
  started: boolean
}) {
  const what = lookingFor(title)
  const w = useWords()
  const carries = offer.line_type
    ? `${offer.line_type.charAt(0).toUpperCase()}${offer.line_type.slice(1)} ${w.lines}`
    : null
  const towns =
    offer.places.length > 0
      ? offer.places.join(", ")
      : "None. It has no name to search by either."
  const townsNote =
    offer.places.length === 0
      ? null
      : offer.from_line
        ? "Along the traced line: its two ends and the largest town it passes."
        : "You named them."
  return (
    <DecisionCardPart
      title={started ? "What cite was given" : "What cite will be given"}
    >
      <DecisionCardRows>
        {what && <DecisionCardRow label="Looks for">{what}</DecisionCardRow>}
        {carries && (
          <DecisionCardRow
            label="Network"
            note="The network you are looking at."
          >
            {carries}
          </DecisionCardRow>
        )}
        <DecisionCardRow label="Section" code>
          {section}
        </DecisionCardRow>
        <DecisionCardRow
          label="Years"
          note={yearsNote(offer.years_basis, offer.years)}
        >
          {yearsWords(offer.years)}
        </DecisionCardRow>
        <DecisionCardRow label="Towns" note={townsNote}>
          {towns}
        </DecisionCardRow>
        {offer.ruled_out.map((r) => (
          <DecisionCardRow
            key={`${r.attribute}:${r.value}`}
            label="Not"
            note={
              r.by === "rejected"
                ? "Rejected earlier, so cite does not look for it again."
                : "You ruled it out."
            }
          >
            {r.value}
          </DecisionCardRow>
        ))}
        <DecisionCardRow
          label="Where"
          note={`Up to ${offer.web_searches} searches and ${offer.pages} pages. Our corpus of the journals is not ready yet.`}
        >
          The web, our list of sources only
        </DecisionCardRow>
      </DecisionCardRows>
    </DecisionCardPart>
  )
}

/** cite's lines shown while it searches: the latest few, the last one going on. */
const LATEST = 3

/**
 * What cite is doing: its latest lines, and all of them on Show all (Figma
 * section 32, board C). Only here: the steps above the answer leave them out.
 */
function SearchDoing({ steps }: { steps: readonly string[] }) {
  const [all, setAll] = useState(false)
  const more = steps.length > LATEST
  return (
    <DecisionCardPart title="What cite is doing">
      {more && (
        <div>
          <DecisionCardLink onClick={() => setAll(!all)} expanded={all}>
            {all
              ? `All ${steps.length} steps. Show the latest`
              : `Latest of ${steps.length} steps. Show all`}
          </DecisionCardLink>
        </div>
      )}
      <DecisionCardProgress
        label="Searching our sources"
        steps={all ? steps : steps.slice(-LATEST)}
        first={all ? 0 : Math.max(0, steps.length - LATEST)}
      />
    </DecisionCardPart>
  )
}

/**
 * What cite did, once it is over: each step it ran or could not (corpus, the
 * web with its searches one a line, pages refused, values turned down),
 * folded (Figma section 32, board A). Only here: not repeated below the card.
 */
function SearchDid({ steps }: { steps: readonly AgentStatement[] }) {
  const [open, setOpen] = useState(false)
  if (steps.length === 0) return null
  return (
    <DecisionCardPart title="What cite did">
      <div>
        <DecisionCardLink onClick={() => setOpen(!open)} expanded={open}>
          {open ? "Hide what was searched" : "Show what was searched"}
        </DecisionCardLink>
      </div>
      {open && (
        <ul className="flex flex-col gap-1.5 type-ui-xs text-muted-foreground">
          {steps.map((step, i) => (
            <li
              key={i}
              className="flex animate-in flex-col gap-1 duration-200 ease-out fade-in"
            >
              {step.text}
              {step.queries && step.queries.length > 0 && (
                <ul
                  aria-label="Searches"
                  className="flex flex-col gap-0.5 border-l border-border-subtle pl-2"
                >
                  {step.queries.map((query) => (
                    <li key={query}>{query}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </DecisionCardPart>
  )
}

const WHO = "A paid search by cite. Takes a few minutes; you can keep working."

export function AgentSearchCard({
  title,
  offer,
}: {
  /** The Agent's words: "Search our sources for the owner". */
  title: string
  offer: SearchOffer
}) {
  const { sectionById } = useStudioData()
  const cards = use(AgentCards)
  const [pressed, setPressed] = useState(false)
  const run = cards.search(offer.id)
  const outcome = cards.outcome(offer.id)
  const section = sectionById.get(offer.section_id)
  const sectionWords = section
    ? section.name
      ? `${section.code} · ${section.name}`
      : sectionLabel(section)
    : offer.section_id.slice(0, 8)
  const busy = cards.start === null

  const started =
    run?.state === "searching" ||
    run?.state === "done" ||
    run?.state === "stopped" ||
    pressed
  const rows = (
    <SearchGiven
      offer={offer}
      title={title}
      section={sectionWords}
      started={started}
    />
  )

  if (run?.state === "searching" || (pressed && !run)) {
    const working = title.replace(/^Search /, "Searching ")
    return (
      <DecisionCard by="agent" label={working}>
        <DecisionCardHead
          by="agent"
          title={working}
          who="cite is reading the pages. The answer comes here when it is done."
          mark={<AppMark fit="icon" state="searching" />}
        />
        {rows}
        <SearchDoing
          steps={
            run?.state === "searching" && run.steps.length > 0
              ? run.steps
              : ["Starting the search"]
          }
        />
        <DecisionCardActions>
          <Button size="sm" variant="outline" onClick={cards.stop}>
            Stop the search
          </Button>
        </DecisionCardActions>
      </DecisionCard>
    )
  }

  if (run?.state === "done") {
    const found = run.statements.filter((s) => s.kind === "finding").length
    const searched = title.replace(/^Search /, "Searched ")
    return (
      <DecisionCard by="agent" label={searched}>
        <DecisionCardHead
          by="agent"
          title={searched}
          who="A paid search by cite."
        />
        {rows}
        <SearchDid
          steps={run.statements.filter((s) => s.kind === "search_step")}
        />
        <DecisionCardOutcome tone="done" title="Done">
          {found === 0
            ? "Nothing was found."
            : `Found ${found === 1 ? "1 passage" : `${found} passages`}, below.`}
        </DecisionCardOutcome>
      </DecisionCard>
    )
  }

  const closed =
    run?.state === "stopped"
      ? {
          title: "Stopped",
          detail:
            "The search was stopped. Nothing was found and nothing was written.",
        }
      : run?.state === "refused"
        ? { title: "Not run", detail: run.text }
        : outcome?.state === "declined"
          ? { title: "Not searched", detail: "Ask again when you want it." }
          : null
  if (closed) {
    return (
      <DecisionCard by="closed" label={title}>
        <DecisionCardHead by="closed" title={title} who={WHO} />
        {rows}
        <DecisionCardOutcome tone="closed" title={closed.title}>
          {closed.detail}
        </DecisionCardOutcome>
      </DecisionCard>
    )
  }

  return (
    <DecisionCard by="agent" label={title}>
      <DecisionCardHead by="agent" title={title} who={WHO} />
      {rows}
      {!offer.ready && (
        <DecisionCardDoubt>
          Say a town it runs through or between, in your own words, and I search
          by it.
        </DecisionCardDoubt>
      )}
      <DecisionCardActions
        aside={
          offer.ready ? (
            <DecisionCardLink
              onClick={() =>
                cards.draft(`Search by ${offer.places.join(", ")}`)
              }
            >
              Change towns
            </DecisionCardLink>
          ) : undefined
        }
      >
        <Button
          size="sm"
          disabled={!offer.ready || busy}
          onClick={() => {
            setPressed(true)
            // Not taken (the Agent was busy after all): back to Ready.
            const taken = cards.start?.(offer.id)
            if (taken instanceof Promise)
              void taken.then((ok) => {
                if (!ok) setPressed(false)
              })
          }}
        >
          Search
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => void cards.report?.(offer.id, "declined")}
        >
          Not now
        </Button>
      </DecisionCardActions>
    </DecisionCard>
  )
}
