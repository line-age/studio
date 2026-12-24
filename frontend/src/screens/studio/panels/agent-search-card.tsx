import { use, useState } from "react"

import { DoneLine } from "@/components/done-line"
import {
  ATTRIBUTE_LABEL,
  type AgentStatement,
  type SearchOffer,
} from "@/data/agent/answer"
import { sectionLabel } from "@/data/derive"
import { valueWords } from "@/data/evidence"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import {
  SearchCard,
  type Given,
  type SearchPlace,
} from "../widgets/citation/search-card"
import { useWords } from "../words-context"
import { AgentCards } from "./agent-cards"

/*
 * A search of our sources, offered before it runs: the citation search card
 * of the redesign (Figma `132:433`), studio#91's SearchCard. What it finds
 * follows it in the thread.
 */

/** What a search's card says it read: "1931 and 1932". */
export function yearsWords(years: readonly number[]): string {
  if (years.length === 0) return "Nearest the first map that shows it"
  const [from, to] = [years[0], years[years.length - 1]]
  if (from === to) return String(from)
  return to === from + 1 ? `${from} and ${to}` : `${from} to ${to}`
}

/** What a search looks for, from the card's title: "The owner". */
function lookingFor(title: string): string | null {
  const what = title.replace(/^Search(ing|ed)? our sources for /, "")
  if (what === title) return null
  return what.charAt(0).toUpperCase() + what.slice(1)
}

type YearsBasis = NonNullable<SearchOffer["years_basis"]>

/** Why a search reads its years, in a note under them. */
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

/** The fact a search looks for, as Details names it: "Owner". */
function factOf(offer: SearchOffer, title: string): string {
  const key = offer.attributes[0]
  return (
    (key ? ATTRIBUTE_LABEL[key] : undefined) ?? lookingFor(title) ?? "A fact"
  )
}

/**
 * What cite is given, each with where it came from (Figma `132:437`,
 * Given): code chose them all, the notes say how.
 */
function givenOf(offer: SearchOffer, carries: string | null): Given[] {
  return [
    ...(carries
      ? [
          {
            label: "Network",
            values: [carries],
            note: "The network you are looking at.",
          },
        ]
      : []),
    {
      label: "Years",
      values: [yearsWords(offer.years)],
      note: yearsNote(offer.years_basis, offer.years) ?? "",
    },
    {
      label: "Towns",
      values: offer.places,
      note:
        offer.places.length === 0
          ? "None. It has no name to search by either."
          : offer.from_line
            ? "Along the traced line: its two ends and the largest town it passes."
            : "You named them.",
    },
    ...offer.ruled_out.map((r) => ({
      label: "Not",
      values: [r.value],
      note:
        r.by === "rejected"
          ? "Rejected earlier, so the Agent does not look for it again."
          : "You ruled it out.",
    })),
  ]
}

/** Our journals: not searched until corpus is reachable (plan 003, C13). */
const JOURNALS: SearchPlace = {
  name: "Our journals",
  note: "Not available yet: not searched.",
}

/**
 * The web: before it runs, what it costs and the most it does; while and
 * after, what it did (`more`).
 */
const web = (offer: SearchOffer, more?: Partial<SearchPlace>): SearchPlace =>
  more
    ? { name: "The web", note: "Our list of sources only.", ...more }
    : {
        name: "The web",
        cost: "Paid · about 3 min",
        note: `Our list of sources only: up to ${offer.web_searches} searches and ${offer.pages} pages.`,
      }

/** What cite did on the web once it ended: each step, its searches under it. */
function didLines(statements: readonly AgentStatement[]): string[] {
  return statements
    .filter((s) => s.kind === "search_step")
    .flatMap((step) => [step.text, ...(step.queries ?? [])])
}

/** "1 passage", "3 passages". */
const passages = (n: number) => (n === 1 ? "1 passage" : `${n} passages`)

/**
 * A search of our sources for one fact of one section, as one card from the
 * request to the end (Figma `132:437`, `132:774`; plan 003, C5). Nothing runs
 * until Search, a paid run; Not now and Change towns spend nothing. While it
 * runs the card shows cite's latest lines and Stop; once it ends it says what
 * was searched, so "nothing" can be trusted, and each way on puts a new
 * request in the message box: it never searches by itself.
 */
export function AgentSearchCard({
  title,
  offer,
}: {
  /** The Agent's words: "Search our sources for the owner". */
  title: string
  offer: SearchOffer
}) {
  const { sectionById } = useStudioData()
  const w = useWords()
  const cards = use(AgentCards)
  const openCitation = useStudio((s) => s.openCitation)
  const [pressed, setPressed] = useState(false)
  const run = cards.search(offer.id)
  const outcome = cards.outcome(offer.id)
  const section = sectionById.get(offer.section_id)
  const name = section ? sectionLabel(section) : offer.section_id.slice(0, 8)
  const code = section?.code ?? offer.section_id.slice(0, 8)
  const busy = cards.start === null
  const fact = factOf(offer, title)
  // The towns go in the box for the person to change; none to change, none offered.
  const changeTowns =
    offer.places.length > 0
      ? () => cards.draft(`Search by ${offer.places.join(", ")}`)
      : undefined
  const held = section?.values.find((v) => v.attribute === fact)
  const value = held?.value == null ? null : valueWords(fact, held.value)
  const carries = offer.line_type
    ? `${offer.line_type.charAt(0).toUpperCase()}${offer.line_type.slice(1)} ${w.lines}`
    : null
  const givenLine = [
    yearsWords(offer.years),
    offer.places.length === 1
      ? "1 town"
      : offer.places.length > 1
        ? `${offer.places.length} towns`
        : null,
  ]
    .filter(Boolean)
    .join(" · ")
  const base = {
    fact,
    section: name,
    code,
    value,
    given: givenOf(offer, carries),
    givenLine,
  }

  if (outcome?.state === "declined" && !run)
    return (
      <DoneLine
        icon="map"
        sentence={`Not searched · ${lookingFor(title) ?? fact}. Ask again when you want it.`}
      />
    )

  if (run?.state === "searching" || (pressed && !run)) {
    const steps = run?.state === "searching" ? run.steps : []
    return (
      <SearchCard
        {...base}
        state="searching"
        status="Searching"
        places={[
          { ...JOURNALS, state: "waiting" },
          web(offer, {
            state: "running",
            lines: steps.length > 0 ? [...steps] : ["Starting the search"],
          }),
        ]}
        note="Stop ends it. Nothing is written until you accept what it finds."
        onStop={cards.stop}
      />
    )
  }

  if (run?.state === "done") {
    const found = run.statements.filter((s) => s.kind === "finding").length
    const lines = didLines(run.statements)
    return (
      <SearchCard
        {...base}
        state={found > 0 ? "done" : "nothing"}
        status={found > 0 ? passages(found) : "Nothing found"}
        places={[
          { ...JOURNALS, state: "waiting" },
          web(offer, {
            state: "done",
            count: found > 0 ? passages(found) : "Nothing",
            lines,
          }),
        ]}
        allSteps={lines.length > 3 ? lines.length : undefined}
        summary={
          found > 0
            ? `${passages(found)} found, below.`
            : "Nothing found for these years and towns."
        }
        note="What was searched is above, so nothing found can be trusted."
        onSearchAgain={() => cards.draft(`${title} again`)}
        ways={
          found > 0
            ? undefined
            : [
                "Widen the years",
                ...(changeTowns ? ["Change towns"] : []),
                // Only a fact the section has a row for can be set by hand.
                ...(section && held ? ["Set it by hand"] : []),
              ]
        }
        onWay={(way) =>
          way === "Set it by hand"
            ? section && openCitation(section.id, fact)
            : way === "Change towns"
              ? changeTowns?.()
              : cards.draft(`${title}, over more years`)
        }
      />
    )
  }

  if (run?.state === "stopped" || run?.state === "refused") {
    const stopped = run.state === "stopped"
    return (
      <SearchCard
        {...base}
        state={stopped ? "stopped" : "failed"}
        status={stopped ? "Stopped" : "Not run"}
        places={[{ ...JOURNALS, state: "waiting" }, web(offer, {})]}
        summary={
          stopped
            ? "Stopped. Nothing was found and nothing was written."
            : `Not run. ${run.text}`
        }
        note="Nothing was written."
        ways={[stopped ? "Search again" : "Try again"]}
        onWay={() => cards.draft(`${title} again`)}
      />
    )
  }

  return (
    <SearchCard
      {...base}
      state="request"
      status="Waits for you"
      places={[{ ...JOURNALS, cost: "Free" }, web(offer)]}
      note="Nothing runs until you press Search"
      searchDisabled={!offer.ready || busy}
      notNowDisabled={busy}
      blocked={
        offer.ready
          ? undefined
          : "Say a town it runs through or between, in your own words, and I search by it."
      }
      onChangeTowns={offer.ready ? changeTowns : undefined}
      onSearch={() => {
        setPressed(true)
        // Not taken (the Agent was busy after all): back to waiting.
        const taken = cards.start?.(offer.id)
        if (taken instanceof Promise)
          void taken.then((ok) => {
            if (!ok) setPressed(false)
          })
      }}
      onNotNow={() => void cards.report?.(offer.id, "declined")}
    />
  )
}
