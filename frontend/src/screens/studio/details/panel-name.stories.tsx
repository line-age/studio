import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { StatusWord } from "@/components/status-word"

import { PanelName } from "./panel-name"

/** The thing clicked last, atop Details and History (Figma `8:410`). */
const meta = {
  title: "Studio/Details/PanelName",
  component: PanelName,
  decorators: [
    (Story) => (
      <div className="w-80 bg-background">
        <Story />
      </div>
    ),
  ],
  args: {
    name: "Marsh Fork to Calder Jct",
    kind: "Section · S-0140",
    actions: (
      <IconButton label="Zoom to" kind="tile">
        <Icon name="focus" />
      </IconButton>
    ),
  },
} satisfies Meta<typeof PanelName>

export default meta
type Story = StoryObj<typeof meta>

/** A section: its name, then what it is and its code. */
export const Section: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading")).toHaveTextContent(
      "Marsh Fork to Calder Jct"
    )
  },
}

/** A pipeline no source names: the orange words, its code beside them. */
export const UnknownName: Story = {
  name: "Unknown name",
  args: {
    name: (
      <span className="flex items-baseline gap-1.5">
        <StatusWord kind="unknown">Unknown name</StatusWord>
        <span className="type-meta text-muted-foreground">P-017</span>
      </span>
    ),
    kind: "Pipeline · 3 sections",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown name")).toBeVisible()
  },
}
