import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Network } from "@/data/schema"
import { toSummary } from "@/data/store/to-network"
import { pipelineTypedError } from "@/data/store/write-edits"
import {
  LINE_1,
  storeLines,
  storeMemberships,
  storeRows,
} from "@/test/store-payloads"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

vi.hoisted(() => vi.resetModules())
vi.mock("@/data/attribute-rules.json", async (original) => {
  const rules = await original<{
    default: typeof import("@/data/attribute-rules.json")
  }>()
  const blank = rules.default.attributes[0]
  const onLines = { ...blank, feature_kinds: ["line"], cardinality: "one" }
  return {
    default: {
      attributes: [
        ...rules.default.attributes,
        {
          ...onLines,
          key: "design_pressure",
          value_type: "quantity",
          networks: ["gas"],
          units: ["psi"],
          min_value: 0,
          base_unit: "psi",
          unit_factors: { psi: 1 },
        },
        {
          ...onLines,
          key: "permit_class",
          value_type: "enum",
          enum_values: ["interstate", "intrastate"],
        },
        { ...onLines, key: "phase_count", networks: ["electric"] },
      ],
    },
  }
})

const load = vi.hoisted(() => ({ network: null as Network | null }))
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(load.network),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

const [first, ...rest] = storeLines()
const said = first.claims.find((c) => c.attribute_key === "name")!
const summary = () =>
  toSummary("Gas network", storeRows(), {
    links: storeMemberships(),
    network: "gas",
    lines: [
      {
        ...first,
        claims: [
          ...first.claims,
          {
            ...said,
            id: "l1-pressure",
            attribute_key: "design_pressure",
            value_text: null,
            value_num: 800,
            value_unit: "psi",
          },
        ],
      },
      ...rest,
    ],
  })

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("an attribute only the rules file knows, on a whole line", () => {
  it("is read from store, cited", () => {
    const line = summary().pipelines.find((p) => p.id === LINE_1)
    const claim = line?.claims.find((c) => c.attribute === "Design pressure")
    expect(claim?.value).toBe("800 psi")
    expect(claim?.citations).not.toHaveLength(0)
  })

  it("shows in the pipeline's Details, editing only where it is typed", async () => {
    load.network = summary()
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    act(() => useStudio.getState().setClicked({ kind: "pipeline", id: LINE_1 }))
    const attributes = within(
      await screen.findByRole("region", { name: "Attributes" })
    )
    expect(attributes.queryByText("Phase count")).toBeNull()
    await user.click(
      attributes.getByRole("button", { name: /^Permit class: Unknown/ })
    )
    expect(
      attributes.getByRole("group", { name: "Claims of Permit class" })
    ).toBeVisible()
    expect(attributes.queryByRole("textbox")).toBeNull()
    await user.click(
      attributes.getByRole("button", { name: /^Design pressure: 800/ })
    )
    expect(attributes.getByRole("spinbutton")).toHaveValue(800)
  })

  it("is checked by its own rule when typed", () => {
    expect(pipelineTypedError("Design pressure", "900 psi")).toBeUndefined()
    expect(pipelineTypedError("Design pressure", "900")).toBe(
      "Give the unit: psi."
    )
  })
})
