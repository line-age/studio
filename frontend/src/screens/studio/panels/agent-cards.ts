import type { AcceptState, Accepting } from "./use-accept-queue"
import { createContext } from "react"

import type {
  AgentStatement,
  AgentStep,
  JournalsSearched,
} from "@/data/agent/answer"
import type { AgentTurn } from "@/data/agent/use-agent"
import type { OutcomeState, Question, SearchChange } from "@/data/question"

/*
 * What became of each card in the chat, read from the thread (plan
 * 2026-11-23-001, D2). A press is an action turn the service records: an
 * outcome (a change made, declined, failed, out of date; a search not run; a
 * finding dismissed) or a search. The thread is shared and kept, so a card
 * shows the same state for everyone and after a reload. Action turns are not
 * drawn as messages: their cards say what came of them.
 */

/** An outcome, as the person's press reported it. */
export interface CardOutcome {
  state: OutcomeState
  detail?: string
}

/**
 * A search a person started, as its turn shows it. `journals` is what our
 * journals matched, once they answered.
 */
export type SearchRun =
  | {
      state: "searching"
      steps: readonly string[]
      journals?: JournalsSearched
    }
  | { state: "done"; statements: readonly AgentStatement[] }
  | { state: "stopped"; journals?: JournalsSearched }
  | { state: "failed"; text: string }
  | { state: "refused"; text: string }

/** Every recorded outcome by card id (an offer's id, or a finding's handle). */
export function outcomesIn(
  turns: readonly AgentTurn[]
): ReadonlyMap<string, CardOutcome> {
  const out = new Map<string, CardOutcome>()
  for (const turn of turns) {
    const action = turn.question.action
    if (action?.kind !== "outcome" || !action.offer || !action.state) continue
    out.set(action.offer, {
      state: action.state,
      ...(action.detail ? { detail: action.detail } : {}),
    })
  }
  return out
}

/** What the person changed on a card before pressing its Search, as sent. */
export const changeOf = (
  turns: readonly AgentTurn[],
  id: string
): SearchChange | undefined =>
  turns.findLast(
    ({ question: { action } }) =>
      action?.kind === "search" && action.offer === id
  )?.question.action?.change

/** A search's own lines and what it found, without the line that started it. */
function searchStatements(turn: AgentTurn): AgentStatement[] {
  return (turn.answer?.statements ?? []).filter(
    (s) => !(s.kind === "citation_request" && s.request)
  )
}

/** The counts a search sends while it runs: its report takes their place. */
const isRunning = (s: AgentStatement) =>
  s.journals != null && s.journals.opened == null

/**
 * The line of a search that could not finish: the first of its report, naming
 * no fact. Searches saved before 2026-12-06 have such lines further on, for
 * their steps.
 */
function failureIn(
  report: readonly AgentStatement[]
): AgentStatement | undefined {
  const first = report.find((s) => !isRunning(s))
  return first?.kind === "searched" && !first.attribute ? first : undefined
}

/**
 * Every search a person started, by offer id. The last turn, while the
 * Agent works, is searching; a search turn whose answer has no report from
 * cite was stopped.
 */
export function searchesIn(
  turns: readonly AgentTurn[],
  working: boolean,
  liveSteps: readonly AgentStep[]
): ReadonlyMap<string, SearchRun> {
  const out = new Map<string, SearchRun>()
  turns.forEach((turn, i) => {
    const action = turn.question.action
    if (action?.kind !== "search" || !action.offer) return
    const last = i === turns.length - 1
    const statements = turn.answer?.statements ?? []
    const started = statements.some(
      (s) => s.kind === "citation_request" && s.request
    )
    const after = searchStatements(turn)
    const report = after.filter((s) => !isRunning(s))
    const matched = after.find((s) => s.journals)?.journals
    const journals = matched ? { journals: matched } : {}
    const failure = failureIn(report)
    if (last && working) {
      out.set(action.offer, {
        state: "searching",
        steps: liveSteps.filter((s) => s.by === "cite").map((s) => s.text),
        ...journals,
      })
    } else if (!started && statements.length > 0) {
      out.set(action.offer, { state: "refused", text: statements[0].text })
    } else if (report.length === 0) {
      out.set(action.offer, { state: "stopped", ...journals })
    } else if (failure) {
      out.set(action.offer, { state: "failed", text: failure.text })
    } else {
      out.set(action.offer, { state: "done", statements: report })
    }
  })
  return out
}

/**
 * The next steps (Figma section 34) a person pressed, by id. Their line goes
 * past: the card they brought is below it.
 */
export function waysTakenIn(turns: readonly AgentTurn[]): ReadonlySet<string> {
  return new Set(
    turns.flatMap((turn) => {
      const action = turn.question.action
      return action?.kind === "way" && action.offer ? [action.offer] : []
    })
  )
}

/** The next steps pressed in this conversation; none outside one. */
export const WaysTaken = createContext<ReadonlySet<string>>(new Set())

/** Whether a turn is a press, drawn on its card and not as a message. */
export function isPress(turn: AgentTurn): boolean {
  const kind = turn.question.action?.kind
  return kind === "outcome" || kind === "propose" || kind === "search"
}

/**
 * The statements of a search turn the thread shows under its card: what the
 * search said and found. One that never started shows nothing: its card says
 * why.
 */
export function shownOfSearch(turn: AgentTurn): AgentStatement[] {
  const started = (turn.answer?.statements ?? []).some(
    (s) => s.kind === "citation_request" && s.request
  )
  // A search's steps, why it failed and what it did not find are on its card: not
  // repeated below. What it found is on it too.
  if (!started) return []
  const report = searchStatements(turn)
  const failure = failureIn(report)
  return report.filter(
    (s) =>
      s.kind !== "search_step" &&
      !s.finding &&
      s !== failure &&
      !(s.kind === "searched" && s.attribute)
  )
}

/** What a card can do, from the conversation. Null while it cannot. */
export interface AgentCardsValue {
  outcome: (id: string) => CardOutcome | undefined
  search: (id: string) => SearchRun | undefined
  /**
   * Report what came of a card: held until the Agent is free, so it is never
   * lost (use-outcome-queue.ts). Null only where nothing can record it.
   */
  report:
    ((id: string, state: OutcomeState, detail?: string) => Promise<void>) | null
  /**
   * Start a search an offer holds: resolves false when it was not taken. Null
   * while the Agent is busy.
   */
  start: ((id: string, change?: SearchChange) => Promise<boolean> | void) | null
  /** What the person changed on the card before pressing Search. */
  changed?: (id: string) => SearchChange | undefined
  /** Accept what a search found, saved and cited. Null while it cannot. */
  accept?: ((items: readonly Accepting[]) => void) | null
  /** What came of accepting a finding, by its handle, in this visit. */
  accepting?: (handle: string) => AcceptState | undefined
  /** Stop the search going on. */
  stop: () => void
  /** Ask a question again: the card's own, for Ask again. */
  ask: ((question: Question) => void) | null
  /** Put words in the message box for the person to finish. */
  draft: (words: string) => void
  /**
   * Whether a change to the view, by its id, is in the answer that arrived
   * last in this visit: only then is it made without a press.
   */
  fresh?: (viewId: string) => boolean
}

export const AgentCards = createContext<AgentCardsValue>({
  outcome: () => undefined,
  search: () => undefined,
  report: null,
  start: null,
  stop: () => undefined,
  ask: null,
  draft: () => undefined,
})

/** The question a card's answer is the answer to, for Ask again. */
export const CardQuestion = createContext<Question | null>(null)

export function drawnStatements(turn: AgentTurn): readonly AgentStatement[] {
  if (turn.question.action?.kind === "search") return shownOfSearch(turn)
  return isPress(turn) ? [] : (turn.answer?.statements ?? [])
}

function decidedIn(turns: readonly AgentTurn[]): ReadonlySet<string> {
  const decided = new Set<string>()
  for (const turn of turns) {
    const action = turn.question.action
    if (action?.finding && turn.answer) decided.add(action.finding)
    if (!action?.offer) continue
    if (action.kind === "search") decided.add(action.offer)
    if (action.kind !== "outcome" || !action.state) continue
    if (action.state === "failed") decided.delete(action.offer)
    else decided.add(action.offer)
  }
  return decided
}

function waitsAs({
  kind,
  change,
  search,
  finding,
}: AgentStatement): string | undefined {
  if (kind === "change_offer") return change?.id
  if (kind === "search_offer") return search?.id
  return finding?.proposable && !finding.in_store ? finding.handle : undefined
}

export function waitingIn(turns: readonly AgentTurn[]): readonly string[] {
  const decided = decidedIn(turns)
  const ids = turns
    .flatMap(drawnStatements)
    .map(waitsAs)
    .filter((id) => id !== undefined)
  const found = turns.flatMap((turn) => {
    const { action } = turn.question
    return action?.kind === "search" &&
      action.offer &&
      searchStatements(turn).some((s) => {
        const handle = waitsAs(s)
        return s.finding && handle && !decided.has(handle)
      })
      ? [action.offer]
      : []
  })
  return [...new Set([...ids.filter((id) => !decided.has(id)), ...found])]
}
