import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { ReferencePill } from "./reference-pill"

const meta = {
  title: "Studio/Agent/Chat/ReferencePill",
  component: ReferencePill,
  parameters: { width: "fit" },
  args: { icon: "section", name: "Alder to Birch" },
} satisfies Meta<typeof ReferencePill>

export default meta
type Story = StoryObj<typeof meta>

export const Section: Story = {}

export const PartOfAPipeline: Story = {
  args: {
    icon: "branch",
    name: "Harlow trunk",
    detail: "3 of 12",
    title: "Harlow trunk · 3 of 12 sections",
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByTitle("Harlow trunk · 3 of 12 sections")
    ).toBeVisible()
  },
}

export const Claim: Story = {
  args: { icon: "label", name: "Diameter", detail: "Alder to Birch" },
}

export const LongName: Story = {
  args: { name: "Calder Valley compressor station to Tolland" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByTitle("Calder Valley compressor station to Tolland")
    ).toBeVisible()
  },
}
