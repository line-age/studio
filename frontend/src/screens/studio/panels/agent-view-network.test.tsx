import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentStatement, ViewChange } from "@/data/agent/answer"
import { parseNetwork } from "@/data/schema"
import { renderInStudio } from "@/test/in-studio"

import { useStudio } from "../studio-store"
import { AgentCards, type AgentCardsValue } from "./agent-cards"
import { AgentStatementView } from "./agent-statement"

/*
 * A change to the view is made only on the network it was asked on (plan
 * 2026-12-14-002, C8): the Agent's code stamps the question's network on
 * it. One for another network than the screen shows (the person switched
 * while the answer came) is never made and records nothing; one from an
 * older thread, with no network, is made as before. On the sample's
 * invented electricity network, whose 1934 edition is its first.
 */

const electricity = () =>
  parseNetwork(
    JSON.parse(
      readFileSync(
        resolve(__dirname, "../../../../public/fixtures/sample-electric.json"),
        "utf8"
      )
    )
  )

const filter = (network?: string): AgentStatement => ({
  kind: "view_change",
  text: "For Studio to set its filters to.",
  refs: [],
  view: {
    id: "v-1",
    told: true,
    filter: "set",
    found: false,
    section_ids: [],
    rule: "first shown on the 1934 map",
    cut_short: false,
    parts: [],
    settings: [
      {
        words: "first shown on the 1934 map",
        filter: "first_shown",
        low: 1934,
        high: 1934,
      },
    ],
    ...(network === undefined ? {} : { network }),
  } satisfies ViewChange,
})

const cards = (): AgentCardsValue => ({
  outcome: () => undefined,
  search: () => undefined,
  report: vi.fn(async () => undefined),
  start: vi.fn(),
  stop: vi.fn(),
  ask: vi.fn(),
  draft: vi.fn(),
  fresh: () => true,
})

async function arrives(statement: AgentStatement) {
  const value = cards()
  await renderInStudio(
    <AgentCards value={value}>
      <AgentStatementView
        statement={statement}
        name={() => null}
        open={() => undefined}
      />
    </AgentCards>,
    electricity()
  )
  return value
}

const editions = () => useStudio.getState().firstSeenEditions

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("a change to the view, and the network on screen", () => {
  it("is not made for another network, says so and records nothing", async () => {
    const value = await arrives(filter("gas"))

    expect(
      screen.getByText(
        "Not made: this was asked on Natural gas, and the screen now shows Electricity."
      )
    ).toBeVisible()
    expect(editions()).toEqual([])
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
    expect(value.report).not.toHaveBeenCalled()
  })

  it("is made on the network it was asked on", async () => {
    const value = await arrives(filter("electric"))

    expect(editions()).toEqual(["ed-1934"])
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      expect.stringMatching(/^Filters set: First shown by the 1934 edition\./)
    )
  })

  it("is made as before when it names no network, as an older thread's does", async () => {
    await arrives(filter())

    expect(editions()).toEqual(["ed-1934"])
    expect(screen.getByRole("button", { name: "Undo" })).toBeVisible()
  })
})
