import { describe, expect, it } from "vitest"

import { agentAnswer } from "./answer"

const EXAMPLES = import.meta.glob(
  "../../../../agent/contract/examples/answer-view-change-filter.json",
  { eager: true, import: "default" }
)
const FILTER = Object.values(EXAMPLES)[0] as Record<string, unknown>

/** The example, its first setting's filter key as an older Agent sent it. */
function keptWith(filter: string): unknown {
  const answer = structuredClone(FILTER) as {
    statements: { view: { settings: { filter: string }[] } }[]
  }
  answer.statements[0].view.settings[0].filter = filter
  return answer
}

describe("an answer kept from before the size filter", () => {
  it.each(["diameter", "voltage"])(
    "still opens, its %s filter read as the network's size",
    (key) => {
      const read = agentAnswer.safeParse(keptWith(key))
      expect(read.success).toBe(true)
      const setting = read.data?.statements[0]
      expect(
        setting && "view" in setting
          ? setting.view?.settings?.[0]?.filter
          : undefined
      ).toBe("size")
    }
  )

  it("still refuses a filter key no network has", () => {
    expect(agentAnswer.safeParse(keptWith("colour")).success).toBe(false)
  })
})
