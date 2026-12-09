import { describe, expect, it } from "vitest"

import { leadRule, wayOn } from "./answer"

/*
 * Studio reads the Agent's answers with its own schema (answer.ts). Where it
 * lists values, it lists the service's own, so an answer is never refused
 * for a value Studio has not heard of (contract: answer.schema.json).
 */

const SCHEMAS = import.meta.glob(
  "../../../../agent/contract/answer.schema.json",
  {
    eager: true,
    import: "default",
  }
)
const schema = Object.values(SCHEMAS)[0] as {
  $defs: Record<string, { properties: Record<string, Record<string, unknown>> }>
}

describe("the answer schema, against the Agent's contract", () => {
  it("knows every lead rule the Agent sends", () => {
    const rule = schema.$defs.Statement.properties.rule as {
      anyOf: { enum?: string[] }[]
    }
    const sent = rule.anyOf.find((a) => a.enum)!.enum
    expect([...leadRule.options].sort()).toEqual([...sent!].sort())
  })

  it("knows every kind of way on the Agent sends", () => {
    const kind = schema.$defs.WayOn.properties.kind as { enum: string[] }
    expect([...wayOn.shape.kind.options].sort()).toEqual([...kind.enum].sort())
  })
})
