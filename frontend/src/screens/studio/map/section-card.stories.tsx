import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { SectionCard } from "./section-card"

/**
 * The card a click on a section opens at the top right of the map (Figma
 * SectionCard, `6:204`). All invented.
 */
const meta = {
  title: "Studio/Map/SectionCard",
  component: SectionCard,
  args: {
    title: "Pell Creek to Orrin",
    facts: [
      { label: "Code", value: "GS-0413" },
      {
        label: "Pipeline",
        value: "Harlow to Dunmere trunk",
        pipelineId: "p-1",
      },
      { label: "Owner", value: "Harlow Gas Company" },
      { label: "Operator", value: null },
      { label: "Diameter", value: "16 in" },
      { label: "First seen", value: "1947" },
      { label: "Last seen", value: null },
      { label: "Length", value: "38 km" },
    ],
    onDock: fn(),
    onClose: fn(),
    onOpenPipeline: fn(),
  },
} satisfies Meta<typeof SectionCard>

export default meta
type Story = StoryObj<typeof meta>

/** A section in a pipeline, two facts Unknown. */
export const InAPipeline: Story = {
  name: "In a pipeline",
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getAllByText("Unknown")).toHaveLength(2)
    await userEvent.click(
      canvas.getByRole("button", { name: "Harlow to Dunmere trunk" })
    )
    await expect(args.onOpenPipeline).toHaveBeenCalledWith("p-1")
  },
}

/** Dock moves it to the right panel; Close shuts it. */
export const DockAndClose: Story = {
  name: "Dock and close",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Dock in the right panel" })
    )
    await expect(args.onDock).toHaveBeenCalled()
    await userEvent.click(canvas.getByRole("button", { name: "Close" }))
    await expect(args.onClose).toHaveBeenCalled()
  },
}

/** Unnamed, in no pipeline: the code is the title. */
export const Unnamed: Story = {
  args: {
    title: "GS-0977",
    facts: [
      { label: "Pipeline", value: "In no pipeline" },
      { label: "Owner", value: null },
      { label: "Operator", value: null },
      { label: "Diameter", value: null },
      { label: "First seen", value: "1953" },
      { label: "Last seen", value: null },
      { label: "Length", value: "4.2 km" },
    ],
  },
}

/** A long name is cut; the two buttons always show. */
export const LongName: Story = {
  name: "Long name cut",
  args: { title: "Pell Creek compressor station to the Orrin river crossing" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Close" })).toBeVisible()
  },
}
