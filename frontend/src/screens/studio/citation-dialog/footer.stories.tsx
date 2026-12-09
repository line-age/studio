import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { testNetwork } from "@/test/network"

import { useStudio } from "../studio-store"
import { CitationFooter } from "./footer"

/** Alder to Birch, from the invented test network: its diameter is cited. */
const section = testNetwork().sections.find((s) => s.id === "s-1")!

/**
 * The foot of the fact window (Figma section 30, `563:24267`): Edit (only
 * for a fact the Edit window can change), Show on map and Done. The window
 * is open on Diameter before each story.
 */
const meta = {
  title: "Studio/FactWindow/Footer",
  component: CitationFooter,
  args: { section, attribute: "Diameter" },
  parameters: { width: "panel-right" },
  beforeEach: () => {
    useStudio.setState(useStudio.getInitialState(), true)
    useStudio.getState().openCitation(section.id, "Diameter")
  },
} satisfies Meta<typeof CitationFooter>

export default meta
type Story = StoryObj<typeof meta>

/** A fact the Edit window can change: Edit, Show on map, Done. */
export const WithEdit: Story = {
  name: "With Edit",
  play: async ({ canvas }) => {
    await expect(
      canvas.getAllByRole("button").map((b) => b.textContent)
    ).toEqual(["Edit", "Show on map", "Done"])
  },
}

/** The Pipeline row's window: nothing to edit here, so no Edit. */
export const PipelineRow: Story = {
  name: "Pipeline row",
  args: { attribute: null },
  play: async ({ canvas }) => {
    await expect(
      canvas.getAllByRole("button").map((b) => b.textContent)
    ).toEqual(["Show on map", "Done"])
  },
}

/** Edit closes the window and opens the section's Edit window. */
export const Edit: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Edit" }))
    await expect(useStudio.getState().openedCitation).toBeNull()
    await expect(useStudio.getState().editing).toEqual({
      kind: "edit-sections",
      sectionIds: [section.id],
    })
  },
}

/** Show on map opens the section, fits the map to it and closes. */
export const ShowOnMap: Story = {
  name: "Show on map",
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show on map" }))
    await expect(useStudio.getState().selectedSectionId).toBe(section.id)
    await expect(useStudio.getState().fit).not.toBeNull()
    await expect(useStudio.getState().openedCitation).toBeNull()
  },
}

/** Done only closes the window. */
export const Done: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Done" }))
    await expect(useStudio.getState().openedCitation).toBeNull()
    await expect(useStudio.getState().editing).toBeNull()
  },
}
