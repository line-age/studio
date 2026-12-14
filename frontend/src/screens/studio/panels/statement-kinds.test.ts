import { describe, expect, it } from "vitest"

import type { AgentStatement } from "@/data/agent/answer"

import { partFor, STATEMENT_KINDS } from "./statement-kinds"

const base = { refs: [], text: "A line" }
const of = (s: Partial<AgentStatement> & Pick<AgentStatement, "kind">) =>
  ({ ...base, ...s }) as AgentStatement

describe("what draws a statement", () => {
  it("draws a card or a line when its payload came", () => {
    const change = {
      id: "c",
      kind: "add",
      section_ids: [],
      left_out: [],
      basis: [],
    }
    expect(
      partFor(of({ kind: "change_offer", change } as never))
    ).toMatchObject({
      part: "change-card",
      title: "A line",
    })
    const way = [{ id: "w", kind: "show", label: "Show it", section_id: "s" }]
    expect(
      partFor(of({ kind: "lead", note: "Why", way } as never))
    ).toMatchObject({
      part: "way-on",
      line: "A line",
      note: "Why",
    })
  })

  it("draws a card or a line whose payload did not come as a sentence", () => {
    for (const kind of [
      "change_offer",
      "search_offer",
      "edit_offer",
      "view_change",
      "lead",
    ] as const)
      expect(partFor(of({ kind }))).toEqual({ part: "sentence" })
    // a lead with steps to take but no second line is a sentence with its buttons
    expect(
      partFor(
        of({
          kind: "lead",
          way: [{ id: "w", kind: "show", label: "Show", section_id: "s" }],
        })
      )
    ).toEqual({ part: "sentence" })
  })

  it("draws a fixed line as a notice and every other kind as a sentence", () => {
    for (const kind of Object.keys(
      STATEMENT_KINDS
    ) as AgentStatement["kind"][]) {
      const drawn = STATEMENT_KINDS[kind].drawn
      if (drawn === "notice")
        expect(partFor(of({ kind }))).toEqual({ part: "notice" })
      if (drawn === "sentence")
        expect(partFor(of({ kind }))).toEqual({ part: "sentence" })
    }
  })
})

describe("a widget", () => {
  it("is drawn as a widget when its spec came, else as a sentence", () => {
    const widget = {
      id: "W1",
      tool: "count",
      title: "T",
      blocks: [],
      source: "S",
      undo: false,
      actions: [],
    }
    expect(partFor(of({ kind: "widget", widget } as never))).toMatchObject({
      part: "widget",
    })
    expect(partFor(of({ kind: "widget" }))).toEqual({ part: "sentence" })
  })
})
