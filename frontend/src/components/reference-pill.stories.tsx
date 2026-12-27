import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { ReferencePill } from "./reference-pill"

const meta = {
  title: "Agent/ReferencePill",
  component: ReferencePill,
  parameters: { width: "fit" },
  args: { icon: "section", name: "Alder to Birch", onRemove: fn() },
} satisfies Meta<typeof ReferencePill>

export default meta
type Story = StoryObj<typeof meta>

export const Section: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Remove Alder to Birch" })
    )
    await expect(args.onRemove).toHaveBeenCalledOnce()
  },
}

export const MapView: Story = {
  args: {
    icon: "pin",
    name: "Around Harlow",
    quiet: true,
    removeLabel: "Do not send the map view, around Harlow",
  },
}

export const PartOfAPipeline: Story = {
  args: {
    icon: "branch",
    name: "Harlow trunk",
    detail: "3 of 12",
    title: "Harlow trunk · 3 of 12 sections",
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", {
        name: "Remove Harlow trunk · 3 of 12 sections",
      })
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

export const Sent: Story = {
  args: { onRemove: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
