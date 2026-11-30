import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { describe, expect, it } from "vitest"

import { sectionStatus, requiredFor } from "./status"
import { wordsOf } from "./network-words"
import { parseNetwork } from "./schema"

const file = (name: string) =>
  JSON.parse(
    readFileSync(resolve(__dirname, "../../public/fixtures", name), "utf8")
  ) as unknown

describe("the sample's electricity network", () => {
  const network = parseNetwork(file("sample-electric.json"))
  const row = (code: string, attribute: string) =>
    network.sections
      .find((s) => s.code === code)!
      .claims!.find((c) => c.attribute === attribute)

  it("is electricity, small, and holds no diameter", () => {
    expect(network.network).toBe("electric")
    expect(network.sections.length).toBeGreaterThan(15)
    expect(network.sections.length).toBeLessThan(40)
    const attributes = new Set(
      network.sections.flatMap((s) => s.values.map((v) => v.attribute))
    )
    expect(attributes.has("Voltage")).toBe(true)
    expect(attributes.has("Diameter")).toBe(false)
  })

  it("has Voltage cited, Unknown, proposed, and two that disagree", () => {
    expect(row("E-0001", "Voltage")).toMatchObject({ value: "132 kV" })
    expect(row("E-0009", "Voltage")).toMatchObject({
      value: null,
      proposals: [],
    })
    expect(row("E-0003", "Voltage")?.proposals).toHaveLength(1)
    const two = row("E-0022", "Voltage")
    expect(two?.entries).toHaveLength(2)
    expect(two?.notice).toMatch(/^Sources disagree: 132 kV and 66 kV/)
  })

  it("marks a section whose own owner is not its line's, in the network's word", () => {
    expect(row("E-0004", "Owner")).toMatchObject({
      value: "Marlow Power Co.",
      notice:
        "Differs from the line, which has Northgate Power Co. One of the two may be wrong.",
    })
    // With none of its own, a section reads its line's.
    expect(row("E-0001", "Owner")).toMatchObject({
      value: "Northgate Power Co.",
      fromPipeline: true,
    })
  })

  it("reads a build date from the status, and counts by Voltage and Build date", () => {
    expect(row("E-0001", "Build date")?.value).toBe("In service by 1933")
    const rule = requiredFor(wordsOf(network))
    const status = (code: string) =>
      sectionStatus(
        network.sections.find((s) => s.code === code)!,
        rule
      )
    expect(status("E-0001")).toBe("done")
    expect(status("E-0003")).toBe("not-started")
    expect(status("E-0005")).toBe("in-progress")
    expect(status("E-0021")).toBe("in-progress")
  })

  it("leaves the gas sample as it was: no network key, so natural gas", () => {
    const gas = parseNetwork(file("sample.json"))
    expect(gas.network).toBeUndefined()
    expect(wordsOf(gas).Line).toBe("Pipeline")
  })
})
