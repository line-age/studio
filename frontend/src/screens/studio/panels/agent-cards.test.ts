import { describe, expect, it } from "vitest"

import type {
  AgentFinding,
  AgentStatement,
  JournalsSearched,
} from "@/data/agent/answer"
import type { AgentTurn } from "@/data/agent/use-agent"
import type { QuestionAction } from "@/data/question"

import {
  changeOf,
  isPress,
  outcomesIn,
  searchesIn,
  shownOfSearch,
  waitingIn,
  waysTakenIn,
} from "./agent-cards"

/* What became of each card, read from the thread's turns. Invented. */

let n = 0
function turn(
  action?: QuestionAction,
  statements?: AgentStatement[]
): AgentTurn {
  n += 1
  return {
    id: `t${n}`,
    question: {
      words: "w",
      about: [],
      network: "gas",
      ...(action ? { action } : {}),
    },
    answer: statements
      ? { version: 2, checked: true, statements, carried: [] }
      : null,
    tools: [],
    steps: [],
  }
}

const started: AgentStatement = {
  kind: "citation_request",
  text: "Searching our sources",
  refs: [],
  request: {
    feature_id: "s",
    attribute_keys: ["owner"],
    priority: "interactive",
    hints: [],
  },
}
const finding: AgentStatement = { kind: "finding", text: "Found", refs: [] }

describe("outcomesIn", () => {
  it("keeps the last outcome of each card, with its words", () => {
    const outcomes = outcomesIn([
      turn({ kind: "outcome", offer: "a", state: "failed", detail: "No." }),
      turn({ kind: "outcome", offer: "a", state: "done", detail: "Yes." }),
      turn({ kind: "outcome", offer: "F1", state: "dismissed" }),
      turn(),
      turn({ kind: "outcome", offer: "b" }),
    ])
    expect(outcomes.get("a")).toEqual({ state: "done", detail: "Yes." })
    expect(outcomes.get("F1")).toEqual({ state: "dismissed" })
    expect(outcomes.has("b")).toBe(false)
  })
})

describe("searchesIn", () => {
  it("is searching while its turn is the last and the Agent works, with cite's steps", () => {
    const runs = searchesIn([turn({ kind: "search", offer: "s1" })], true, [
      { text: "Reading the data", done: true },
      { text: "Reading page 3", done: false, by: "cite" },
    ])
    expect(runs.get("s1")).toEqual({
      state: "searching",
      steps: ["Reading page 3"],
    })
  })

  it("is done with what it found, without the line that started it", () => {
    const runs = searchesIn(
      [turn({ kind: "search", offer: "s1" }, [started, finding])],
      false,
      []
    )
    expect(runs.get("s1")).toEqual({ state: "done", statements: [finding] })
  })

  it("was stopped when nothing came back after it started", () => {
    const runs = searchesIn(
      [turn({ kind: "search", offer: "s1" }, [started])],
      false,
      []
    )
    expect(runs.get("s1")).toEqual({ state: "stopped" })
  })

  const counted = (journals: Partial<JournalsSearched>): AgentStatement => ({
    kind: "search_step",
    text: "Searching our journals",
    refs: [],
    journals: { passages: 463, listed: 10, pages: [], ...journals },
  })
  const matched = { passages: 463, listed: 10, pages: [] }

  it("carries what our journals matched while it runs", () => {
    const searching = turn({ kind: "search", offer: "s1" }, [
      started,
      counted({}),
    ])
    expect(searchesIn([searching], true, []).get("s1")).toEqual({
      state: "searching",
      steps: [],
      journals: matched,
    })
  })

  it("was stopped when only its running counts came back, and keeps them", () => {
    const stopped = turn({ kind: "search", offer: "s1" }, [
      started,
      counted({}),
    ])
    expect(searchesIn([stopped], false, []).get("s1")).toEqual({
      state: "stopped",
      journals: matched,
    })
  })

  it("failed when it ended with a line that names no fact, said on the card only", () => {
    const failed = turn({ kind: "search", offer: "s1" }, [
      started,
      { kind: "searched", text: "Could not be reached.", refs: [] },
    ])
    expect(searchesIn([failed], false, []).get("s1")).toEqual({
      state: "failed",
      text: "Could not be reached.",
    })
    expect(shownOfSearch(failed)).toEqual([])
  })

  it("is done when saved with its steps as lines that name no fact, after what it found", () => {
    const step: AgentStatement = {
      kind: "searched",
      text: "The web: 3 searches, 2 pages read.",
      refs: [],
    }
    const saved = turn({ kind: "search", offer: "s1" }, [
      started,
      finding,
      step,
    ])
    expect(searchesIn([saved], false, []).get("s1")).toEqual({
      state: "done",
      statements: [finding, step],
    })
    expect(shownOfSearch(saved)).toEqual([finding, step])
  })

  it("was refused when it never started, in the Agent's words", () => {
    const refusal: AgentStatement = {
      kind: "refusal",
      text: "A search is already running.",
      refs: [],
    }
    const runs = searchesIn(
      [turn({ kind: "search", offer: "s1" }, [refusal])],
      false,
      []
    )
    expect(runs.get("s1")).toEqual({
      state: "refused",
      text: "A search is already running.",
    })
  })

  it("ignores every turn that is not a search", () => {
    expect(
      searchesIn([turn(), turn({ kind: "propose", finding: "F1" })], false, [])
        .size
    ).toBe(0)
  })
})

describe("a press is drawn on its card", () => {
  it("is not a message: an outcome, a Propose, a Search", () => {
    expect(isPress(turn({ kind: "outcome", offer: "a", state: "done" }))).toBe(
      true
    )
    expect(isPress(turn({ kind: "propose", finding: "F1" }))).toBe(true)
    expect(isPress(turn({ kind: "search", offer: "s1" }))).toBe(true)
    expect(isPress(turn())).toBe(false)
  })

  it("shows what a search found under its card", () => {
    expect(
      shownOfSearch(turn({ kind: "search", offer: "s1" }, [started, finding]))
    ).toEqual([finding])
  })

  it("keeps a search's steps on its card, not under it", () => {
    const notFound: AgentStatement = {
      kind: "searched",
      text: "Searched, not found: the owner of Alder to Birch.",
      refs: [],
      attribute: "owner",
    }
    const step: AgentStatement = {
      kind: "search_step",
      text: "Searched the web, our sources only: 2 searches.",
      refs: [],
      queries: ["Alder pipe line", "Birch gas line"],
    }
    const searched = turn({ kind: "search", offer: "s1" }, [
      started,
      notFound,
      step,
    ])
    expect(shownOfSearch(searched)).toEqual([])
    expect(searchesIn([searched], false, []).get("s1")).toEqual({
      state: "done",
      statements: [notFound, step],
    })
  })
})

describe("found in review", () => {
  it("shows nothing under the card of a search that never started: the card says why", () => {
    const refusal: AgentStatement = {
      kind: "refusal",
      text: "A search is already running.",
      refs: [],
    }
    expect(
      shownOfSearch(turn({ kind: "search", offer: "s1" }, [refusal]))
    ).toEqual([])
  })
})

describe("what was changed on a search card", () => {
  it("is what its press sent, and nothing for one sent as offered", () => {
    const change = { places: ["Birch"] }
    const turns = [
      turn({ kind: "search", offer: "s1", change }),
      turn({ kind: "search", offer: "s2" }),
    ]
    expect(changeOf(turns, "s1")).toEqual(change)
    expect(changeOf(turns, "s2")).toBeUndefined()
    expect(changeOf(turns, "s3")).toBeUndefined()
  })
})

describe("the next steps pressed", () => {
  it("are the offers of way presses, and nothing else", () => {
    const taken = waysTakenIn([
      turn({ kind: "way", offer: "w-1" }),
      turn({ kind: "search", offer: "o-1" }),
      turn(),
      turn({ kind: "way" }),
    ])
    expect([...taken]).toEqual(["w-1"])
  })
})

describe("waiting for a press", () => {
  const offer: AgentStatement = {
    kind: "search_offer",
    text: "Search our sources for the owner",
    refs: [],
    search: {
      id: "offer-9",
      section_id: "s",
      attributes: ["owner"],
      years: [],
      places: [],
      from_line: false,
      ready: true,
      ruled_out: [],
      pages: 0,
    },
  }

  const found = (more: Partial<AgentFinding> = {}): AgentStatement => ({
    ...finding,
    finding: {
      handle: "F1",
      section_id: "s",
      attribute: "owner",
      value: "Alder Gas",
      date_words: "",
      quote: "Alder Gas owns it.",
      source: "Invented Journal",
      title: "Invented issue",
      url: "https://example.org/1",
      confidence: 0.9,
      checks: [],
      lead: false,
      flags: [],
      places_matched: [],
      places_given: [],
      proposable: true,
      ...more,
    },
  })
  const offered = turn(undefined, [offer])
  const searched = turn({ kind: "search", offer: "offer-9" }, [
    started,
    found(),
  ])

  it("still waits after something else was asked and answered", () => {
    expect(waitingIn([offered, turn(undefined, [finding])])).toEqual([
      "offer-9",
    ])
  })

  it("waits on a card a next step brought", () => {
    expect(waitingIn([turn({ kind: "way", offer: "w-1" }, [offer])])).toEqual([
      "offer-9",
    ])
  })

  it("waits on what a search found once the search was pressed", () => {
    expect(waitingIn([offered, searched])).toEqual(["offer-9"])
  })

  it("counts a finding shown twice once", () => {
    expect(
      waitingIn([turn(undefined, [found()]), turn(undefined, [found()])])
    ).toEqual(["F1"])
  })

  it("does not wait on a finding that cannot be proposed or is already held", () => {
    expect(
      waitingIn([
        turn(undefined, [
          found({ proposable: false }),
          found({ handle: "F2", in_store: "candidate" }),
        ]),
      ])
    ).toEqual([])
  })

  it("waits no more once a finding is proposed or declined", () => {
    const proposed = turn({ kind: "propose", finding: "F1" }, [
      { kind: "proposed", text: "Proposed.", refs: [] },
    ])
    const declined = turn({ kind: "outcome", offer: "F1", state: "dismissed" })
    expect(waitingIn([searched, proposed])).toEqual([])
    expect(waitingIn([searched, declined])).toEqual([])
  })

  it("waits again when a Propose was stopped or a change could not be saved", () => {
    expect(
      waitingIn([searched, turn({ kind: "propose", finding: "F1" })])
    ).toEqual(["offer-9"])
    expect(
      waitingIn([
        offered,
        turn({ kind: "outcome", offer: "offer-9", state: "failed" }),
      ])
    ).toEqual(["offer-9"])
  })

  it("does not wait on an answer with no card, or on no answer", () => {
    expect(waitingIn([turn(undefined, [finding])])).toEqual([])
    expect(waitingIn([turn()])).toEqual([])
    expect(waitingIn([])).toEqual([])
  })
})
