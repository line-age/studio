import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { ContextCard, type ContextRow } from "./context-card"

const ROWS: ContextRow[] = [
  {
    id: "selection",
    icon: "tool-select",
    label: "Selection",
    value: "3 sections",
    note: "Harlow trunk · Oklahoma",
  },
  {
    id: "attached",
    icon: "section",
    label: "Attached",
    value: "Alder to Birch",
  },
  {
    id: "filter",
    icon: "filter",
    label: "Filter",
    value: "Owner is Harlow Gas Company",
  },
]

const meta = {
  title: "Studio/Agent/Chat/ContextCard",
  component: ContextCard,
  parameters: { width: "chat" },
  args: { rows: ROWS, onRemove: fn(), onClear: fn(), onPick: fn() },
} satisfies Meta<typeof ContextCard>

export default meta
type Story = StoryObj<typeof meta>

export const SeveralThings: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Take off attached Alder to Birch" })
    )
    await expect(args.onRemove).toHaveBeenCalledWith("attached")
    await userEvent.click(canvas.getByRole("button", { name: "Clear" }))
    await expect(args.onClear).toHaveBeenCalledOnce()
    await userEvent.click(
      canvas.getByRole("button", { name: "Pick on the map" })
    )
    await expect(args.onPick).toHaveBeenCalledOnce()
  },
}

export const MapViewAlone: Story = {
  args: {
    rows: [
      {
        id: "view",
        icon: "pin",
        label: "Map view",
        value: "Around Harlow",
        note: "about 80 km across",
      },
    ],
  },
}

export const LongNames: Story = {
  args: {
    rows: [
      {
        ...ROWS[1],
        value: "Calder Valley compressor station to Tolland junction north",
        note: "whole pipeline",
      },
    ],
  },
}

export const MoreThanSix: Story = {
  args: {
    rows: Array.from({ length: 9 }, (_, i) => ({
      ...ROWS[1],
      id: `row-${i}`,
      value: `Section ${i + 1}`,
    })),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(9)
  },
}

export const Picking: Story = {
  args: { rows: [], onPick: undefined },
}
