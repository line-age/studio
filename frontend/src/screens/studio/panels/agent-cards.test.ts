import { describe, expect, it } from "vitest"

import type { AgentStatement } from "@/data/agent/answer"
import type { AgentTurn } from "@/data/agent/use-agent"
import type { QuestionAction } from "@/data/question"

import {
  isPress,
  outcomesIn,
  searchesIn,
  shownOfSearch,
  waitingFor,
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
    expect(shownOfSearch(searched)).toEqual([notFound])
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
      web_searches: 0,
      pages: 0,
    },
  }

  it("waits while the last answer offers a card no press answered", () => {
    expect(waitingFor([turn(undefined, [offer])])).toBe(true)
  })

  it("waits no more once the card was pressed", () => {
    expect(
      waitingFor([
        turn(undefined, [offer]),
        turn({ kind: "search", offer: "offer-9" }, [started]),
      ])
    ).toBe(false)
  })

  it("does not wait on an answer with no card, or on no answer", () => {
    expect(waitingFor([turn(undefined, [finding])])).toBe(false)
    expect(waitingFor([turn()])).toBe(false)
    expect(waitingFor([])).toBe(false)
  })
})
