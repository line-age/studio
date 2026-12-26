import { describe, expect, it } from "vitest"

import { agentAnswer } from "./answer"
import { savedMessage, sentStepsOf, threadIdFor, turnsFrom } from "./use-agent"

// The service's own examples (studio/agent/contract/), so the two sides cannot drift.
const EXAMPLES = import.meta.glob(
  "../../../../agent/contract/examples/*.json",
  {
    eager: true,
    import: "default",
  }
)
const example = (name: string) =>
  structuredClone(
    EXAMPLES[`../../../../agent/contract/examples/${name}.json`]
  ) as Record<string, unknown>

const question = {
  words: "Who owns this section?",
  about: [{ kind: "section", id: "11111111-1111-4111-8111-111111111111" }],
  network: "gas",
}

describe("the answer contract", () => {
  it.each([
    "answer-fact",
    "answer-unknown-with-proposal",
    "answer-refusal",
    "answer-not-implemented",
    "answer-help",
    "answer-failure",
    "answer-context",
    "answer-citation-request",
    "answer-finding",
    "answer-proposed",
    "answer-widget",
    "answer-widget-gaps",
    "answer-widget-known",
    "answer-widget-over-editions",
    "answer-widget-section",
    "answer-widget-history",
    "answer-widget-owned",
    "answer-view-change-colour-by",
    "answer-view-change-colour-set",
  ])("reads the service's example %s", (name) => {
    expect(agentAnswer.safeParse(example(name)).success).toBe(true)
  })
})

describe("a chat saved before not_yet was renamed", () => {
  it("reads its not_yet statement as not_implemented", () => {
    const saved = example("answer-not-implemented") as {
      statements: { kind: string }[]
    }
    const old = {
      ...saved,
      statements: saved.statements.map((s) => ({ ...s, kind: "not_yet" })),
    }
    const parsed = agentAnswer.parse(old)
    expect(parsed.statements.map((s) => s.kind)).toEqual(
      saved.statements.map(() => "not_implemented")
    )
  })
})

describe("turns of the conversation", () => {
  it("pairs each question with the checked answer that names it", () => {
    const turns = turnsFrom([
      {
        id: "q1",
        type: "human",
        content: "Who owns this section?",
        additional_kwargs: { question },
      },
      {
        id: "answer-q1",
        type: "ai",
        content: "",
        additional_kwargs: {
          answer: example("answer-fact"),
          answers: "q1",
          tools: ["read_feature"],
        },
      },
      { id: "q2", type: "human", content: "And now?", additional_kwargs: {} },
    ])
    expect(
      turns.map((t) => [t.id, t.answer?.statements.length ?? null])
    ).toEqual([
      ["q1", 1],
      ["q2", null],
    ])
    expect(turns[0].question.about).toHaveLength(1)
    expect(turns[0].tools).toEqual(["read_feature"])
  })

  it("never shows an answer the service did not check", () => {
    const unchecked = { ...example("answer-fact"), checked: false }
    const turns = turnsFrom([
      {
        id: "q1",
        type: "human",
        content: "?",
        additional_kwargs: { question },
      },
      {
        id: "a",
        type: "ai",
        content: "",
        additional_kwargs: { answer: unchecked, answers: "q1" },
      },
    ])
    expect(turns[0].answer).toBeNull()
  })

  it("does not count a question twice when it comes live and saved", () => {
    const human = {
      id: "q1",
      type: "human",
      content: "?",
      additional_kwargs: { question },
    }
    expect(turnsFrom([human, human])).toHaveLength(1)
  })

  it("reads a message saved as a serialised LangChain object", () => {
    const saved = {
      lc: 1,
      type: "constructor",
      id: ["langchain_core", "messages", "AIMessage"],
      kwargs: {
        id: "answer-q1",
        type: "ai",
        content: "",
        additional_kwargs: { answers: "q1" },
      },
    }
    expect(savedMessage(saved)).toMatchObject({ id: "answer-q1", type: "ai" })
  })
})

describe("the tags of a saved question", () => {
  const read = (tags: unknown) =>
    turnsFrom([
      {
        id: "q1",
        type: "human",
        content: question.words,
        additional_kwargs: { question, tags },
      },
    ])[0].question.tags
  const tag = { start: 9, end: 21, kind: "section", ids: ["s-1"] }

  it("come back with it", () => {
    expect(read([tag])).toEqual([tag])
  })

  it.each([
    ["not a list", "x"],
    ["past the end of the words", [{ ...tag, end: 400 }]],
    ["of a kind Studio does not know", [{ ...tag, kind: "town" }]],
    ["none", undefined],
  ])("%s: the words are read plain", (_, tags) => {
    expect(read(tags)).toBeUndefined()
  })
})

describe("a person's own chat", () => {
  it("is always the same thread for the same login, whatever its case", () => {
    expect(threadIdFor("example-reviewer")).toBe(
      threadIdFor("Example-Reviewer")
    )
  })

  it("is a different thread for a different login", () => {
    expect(threadIdFor("example-reviewer")).not.toBe(
      threadIdFor("example-reviewes")
    )
  })

  it("has the form of a UUID, which the service asks of a thread id", () => {
    expect(threadIdFor("example-reviewer")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/
    )
  })
})

describe("the steps sent while the Agent works", () => {
  const steps = [{ text: "count", done: false, phase: "tool", tool: "count" }]

  it("reads them from the custom event's payload", () => {
    expect(sentStepsOf({ name: "", payload: { steps } })).toEqual(steps)
  })

  it("reads them when the event is the payload itself", () => {
    expect(sentStepsOf({ steps })).toEqual(steps)
  })

  it("leaves any other event alone", () => {
    expect(sentStepsOf({ payload: { progress: 3 } })).toBeNull()
    expect(sentStepsOf("text")).toBeNull()
  })
})
