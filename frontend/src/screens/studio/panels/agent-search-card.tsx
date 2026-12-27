import { use, useState } from "react"

import { DoneLine } from "@/components/done-line"
import {
  ATTRIBUTE_LABEL,
  type AgentStatement,
  type JournalsSearched,
  type SearchOffer,
} from "@/data/agent/answer"
import { plural, sectionLabel } from "@/data/derive"
import { valueWords } from "@/data/evidence"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { SearchCard, type Given } from "../widgets/citation/search-card"
import { useWords } from "../words-context"
import { AgentCards } from "./agent-cards"

/*
 * A search of our journals, offered before it runs: the citation search card
 * of the redesign (Figma `132:433`). What it finds follows it in the thread.
 */

/** What a search's card says it read: "1931 and 1932". */
export function yearsWords(years: readonly number[]): string {
  if (years.length === 0)
    return "The five years up to the first map that shows it"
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
export function yearsNote(basis: YearsBasis | null | undefined): string | null {
  if (!basis) return null
  if (basis.kind === "maps")
    return `The ${basis.without} map does not show the line; the ${basis.first} map does.`
  if (basis.kind === "asked") return "The years you gave."
  return `The ${basis.first} map shows the line, and there is no earlier map to count back from.`
}

/** The facts a search looks for, as Details names them: "Owner". */
function factsOf(offer: SearchOffer, title: string): string[] {
  const named = offer.attributes.flatMap((key) => ATTRIBUTE_LABEL[key] ?? [])
  return named.length > 0 ? named : [lookingFor(title) ?? "A fact"]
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
      note: yearsNote(offer.years_basis) ?? "",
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

/**
 * What a search did, a line each. The journals' own line is the card's counts;
 * an answer saved when a search read the web lists its searches too.
 */
function didLines(statements: readonly AgentStatement[]): string[] {
  return statements
    .filter((s) => s.kind === "search_step" && !s.journals)
    .flatMap((step) => [step.text, ...(step.queries ?? [])])
}

const passages = (n: number) => plural(n, "passage")

/** "463 passages · 10 pages listed · 5 opened", as far as they are known. */
function countsWords(journals: JournalsSearched | undefined): string {
  if (!journals) return ""
  return [
    passages(journals.passages),
    `${plural(journals.listed, "page")} listed`,
    journals.opened == null ? null : `${journals.opened} opened`,
    journals.strength === "weak" ? "weak leads" : null,
  ]
    .filter(Boolean)
    .join(" · ")
}

/**
 * A search of our journals for one fact of one section, as one card from the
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
  const facts = factsOf(offer, title)
  const [fact] = facts
  // The towns go in the box for the person to change; none to change, none offered.
  const changeTowns =
    offer.places.length > 0
      ? () => cards.draft(`Search by ${offer.places.join(", ")}`)
      : undefined
  const held =
    facts.length === 1
      ? section?.values.find((v) => v.attribute === fact)
      : undefined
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
    fact: facts.join(", "),
    verb: facts.length === 1 ? ("is" as const) : ("are" as const),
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
        place={{
          state: "running",
          note: countsWords(
            run?.state === "searching" ? run.journals : undefined
          ),
          lines: steps.length > 0 ? [...steps] : ["Starting the search"],
        }}
        note="Stop ends it. Nothing is written until you accept what it finds."
        onStop={cards.stop}
      />
    )
  }

  if (run?.state === "done") {
    const found = run.statements.filter((s) => s.kind === "finding").length
    const lines = didLines(run.statements)
    const journals = run.statements.find((s) => s.journals)
    return (
      <SearchCard
        {...base}
        state={found > 0 ? "done" : "nothing"}
        status={found > 0 ? passages(found) : "Nothing found"}
        place={{
          state: "done",
          note: countsWords(journals?.journals ?? undefined),
          lines,
          pages: journals?.journals?.pages,
          queries: journals?.journals?.queries,
        }}
        allSteps={lines.length > 3 ? lines.length : undefined}
        summary={
          found > 0
            ? `${passages(found)} found, below.`
            : (journals?.text ?? "Nothing found for these years and towns.")
        }
        note="What was searched is above."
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

  if (run) {
    const stopped = run.state === "stopped"
    return (
      <SearchCard
        {...base}
        state={stopped ? "stopped" : "failed"}
        status={
          stopped ? "Stopped" : run.state === "failed" ? "Failed" : "Not run"
        }
        place={{ note: stopped ? countsWords(run.journals) : "" }}
        summary={
          stopped
            ? "Stopped. Nothing was found and nothing was written."
            : run.state === "failed"
              ? run.text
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
      place={{
        cost: "Paid",
        note:
          offer.pages === 1
            ? "Reads the page that fits best."
            : `Reads up to ${offer.pages} of the pages that name it or its towns.`,
      }}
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
