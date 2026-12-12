import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Suspense } from "react"
import { beforeEach, describe, expect, it } from "vitest"

import { testNetwork } from "@/test/network"

import { LeftPanelContext } from "../left-panel-context"
import { PropertiesPanel } from "../panels/properties-panel"
import { SectionPeek } from "./section-peek"
import { StudioDataProvider } from "../studio-data"
import { useStudio } from "../studio-store"

/** The right panel with North line's two sections listed. */
async function renderTree() {
  const network = Promise.resolve(testNetwork())
  useStudio.getState().select(["s-1", "s-2"])
  await act(async () => {
    render(
      <Suspense fallback="Loading">
        <LeftPanelContext
          value={{
            panel: "pipelines",
            open: true,
            openPanel: () => {},
            togglePanel: () => {},
            toggleOpen: () => {},
            shown: true,
            rightShown: true,
            keep: () => {},
          }}
        >
          <StudioDataProvider network={network}>
            <PropertiesPanel />
          </StudioDataProvider>
        </LeftPanelContext>
      </Suspense>
    )
  })
  return userEvent.setup()
}

const row = (name: RegExp) => screen.getByRole("treeitem", { name })

beforeEach(() => {
  localStorage.clear()
  useStudio.setState(useStudio.getInitialState(), true)
})

/** The card as the map shows it, beside the pointer. */
async function renderCard(id: string) {
  const network = Promise.resolve(testNetwork())
  await act(async () => {
    render(
      <Suspense fallback="Loading">
        <StudioDataProvider network={network}>
          <SectionPeek
            peek={{
              id,
              leaving: false,
              anchor: {
                kind: "pointer",
                x: 100,
                y: 100,
                within: { left: 0, top: 0, right: 1200, bottom: 900 },
              },
            }}
          />
        </StudioDataProvider>
      </Suspense>
    )
  })
  return screen.getByRole("tooltip")
}

describe("The card of a section pointed at on the map", () => {
  it("shows the section's basic facts", async () => {
    const card = await renderCard("s-1")
    expect(card).toHaveTextContent("Alder to Birch")
    expect(card).toHaveTextContent("S-0001")
    expect(card).toHaveTextContent("North line · P-001")
    const fact = (label: string) =>
      within(card).getByText(label).nextElementSibling
    expect(fact("Owner")).toHaveTextContent("Yew Fuel Co., Alder Gas Co.")
    expect(fact("Diameter")).toHaveTextContent("12 in")
    expect(fact("Length")).toHaveTextContent("110 km")
    expect(card).not.toHaveTextContent("waiting")
  })

  it("says Unknown in words and that a proposal waits, never the proposed value", async () => {
    const card = await renderCard("s-2")
    expect(
      within(card).getByText("Diameter").nextElementSibling
    ).toHaveTextContent("Unknown")
    expect(card).toHaveTextContent("1 proposal waiting")
    expect(card).not.toHaveTextContent("8 in")
  })
})

describe("Pointing at a section's row", () => {
  it("tells the map which section's row the pointer is on, and stops when it leaves", async () => {
    const user = await renderTree()
    await user.hover(row(/Birch to Cedar/))
    expect(useStudio.getState().pointedSectionId).toBe("s-2")

    await user.hover(screen.getByText("Sections"))
    expect(useStudio.getState().pointedSectionId).toBeNull()
  })

  it("shows no card: the card is the map's", async () => {
    const user = await renderTree()
    await user.hover(row(/Alder to Birch/))
    await new Promise((done) => setTimeout(done, 300))
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument()
  })

  it("changes nothing: the selection and the section being read stay", async () => {
    const user = await renderTree()
    const before = useStudio.getState()
    await user.hover(row(/Birch to Cedar/))

    const after = useStudio.getState()
    expect([...after.selection]).toEqual([...before.selection])
    expect(after.selectedSectionId).toBe(before.selectedSectionId)
    expect(after.expandedSectionIds).toBe(before.expandedSectionIds)
  })

  it("marks nothing for a touch", async () => {
    const user = await renderTree()
    await user.pointer({
      keys: "[TouchA>]",
      target: row(/Alder to Birch/),
    })
    expect(useStudio.getState().pointedSectionId).toBeNull()
  })
})
