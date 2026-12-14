import { use } from "react"

import { DoneAction, DoneLine } from "@/components/done-line"
import type { AgentStatement } from "@/data/agent/answer"

import { AgentCards, CardQuestion } from "./agent-cards"

/*
 * A fixed line, written by code (redesign Figma, Agent actions board 10: a
 * done line, plain grey, one line and at most one next step).
 * A refusal or something the Agent cannot do yet, a failure, a search that
 * found nothing. A next step that would search again puts words in the box for
 * the person to finish; it never starts a paid run by itself.
 */

/** "Searched, not found: ..." and "The search could not finish" are cite's. */
function isNotFound(statement: AgentStatement): boolean {
  return (
    statement.kind === "searched" &&
    statement.text.startsWith("Searched, not found")
  )
}

export function AgentNotice({ statement }: { statement: AgentStatement }) {
  const cards = use(AgentCards)
  const question = use(CardQuestion)
  const notFound = isNotFound(statement)
  return (
    <div data-kind={statement.kind}>
      <DoneLine
        icon={statement.kind === "searched" ? "map" : "ask"}
        sentence={statement.text}
        word={
          statement.kind === "failure" && question && cards.ask ? (
            <DoneAction onClick={() => cards.ask?.(question)}>
              Try again
            </DoneAction>
          ) : notFound ? (
            <DoneAction
              onClick={() => cards.draft("Search other years: from ")}
            >
              Search other years
            </DoneAction>
          ) : undefined
        }
      >
        {notFound && (
          <div className="pl-6">
            <DoneAction onClick={() => cards.draft("Search by ")}>
              Change towns
            </DoneAction>
          </div>
        )}
      </DoneLine>
    </div>
  )
}
