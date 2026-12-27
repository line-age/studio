import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { StatusWord } from "@/components/status-word"

import { PanelName } from "./panel-name"

/** The thing clicked last, atop Details and History (Figma `384:3378`). */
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
    type: "Section",
    icon: "section",
    name: "Marsh Fork to Calder Jct",
    about: "S-0140",
    actions: (
      <IconButton label="Zoom to" kind="tile">
        <Icon name="focus" />
      </IconButton>
    ),
  },
} satisfies Meta<typeof PanelName>

export default meta
type Story = StoryObj<typeof meta>

/** A section: its icon, its name, then its kind and code. */
export const Section: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading")).toHaveTextContent(
      "Marsh Fork to Calder Jct"
    )
    await expect(canvas.getByText("Section · S-0140")).toBeVisible()
  },
}

/** A pipeline no source names: the orange words, its code under them. */
export const UnknownName: Story = {
  name: "Unknown name",
  args: {
    type: "Pipeline",
    icon: "line",
    name: <StatusWord kind="unknown">Unknown name</StatusWord>,
    about: "P-017",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown name")).toBeVisible()
  },
}

/** A named pipeline: its name and its kind say it all. */
export const Pipeline: Story = {
  args: {
    type: "Pipeline",
    icon: "line",
    name: "Calder Valley",
    about: undefined,
  },
}

/** Several sections selected: how many is the name, where they are under it. */
export const Selection: Story = {
  args: {
    type: "Selection",
    icon: "tool-select",
    name: "3 sections",
    about: "In 2 pipelines, 1 section in none",
  },
}

/** A row of the left list that is no one thing. */
export const Set: Story = {
  args: {
    type: undefined,
    icon: "layers",
    name: "All sections",
    about: "38 sections · 7 pipelines · 987 mi",
  },
}
