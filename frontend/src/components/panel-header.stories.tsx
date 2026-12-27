import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "./icons/icon"
import { PanelHeader } from "./panel-header"
import { Button } from "./ui/button"

/**
 * Head of a side panel (Figma `PanelHeader`, `61:111`): optional icon,
 * title, a quiet count, then what the panel needs on the right.
 */
const meta = {
  title: "Layout/PanelHeader",
  component: PanelHeader,
  args: { title: "Network", meta: "2 pipelines · 42 sections" },
} satisfies Meta<typeof PanelHeader>

export default meta
type Story = StoryObj<typeof meta>

/** Title and a quiet count. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Network" })).toBeVisible()
  },
}

/** With an icon and a divider, as the right panel heads a selection. */
export const WithIcon: Story = {
  name: "With icon",
  args: { icon: "line", title: "North line", meta: "P-0012", divider: true },
  parameters: { width: "panel-right" },
}

/** A way back before the title and one action on the right, as Filters has. */
export const WithActions: Story = {
  name: "With actions",
  args: {
    title: "Filters · All",
    meta: "2 on",
    divider: true,
    className: "pl-1.5",
    leading: (
      <Button variant="ghost" size="icon-sm" aria-label="Back" onClick={fn()}>
        <Icon name="arrow-left" />
      </Button>
    ),
    children: (
      <Button variant="ghost" size="sm">
        Clear all
      </Button>
    ),
  },
}

/** Nothing selected: the title alone. */
export const Empty: Story = {
  args: { title: "Nothing selected", meta: undefined, divider: true },
  parameters: { width: "panel-right" },
}

/** A long title is cut; the count and actions keep their room. */
export const LongTitle: Story = {
  name: "Long title cut",
  args: {
    icon: "line",
    title: "Wexley Junction to Adair Compressor Station No. 4 and beyond",
    meta: "S-0149",
    children: (
      <Button variant="ghost" size="sm">
        Edit
      </Button>
    ),
  },
  parameters: { width: "panel-right" },
  play: async ({ canvas }) => {
    const title = canvas.getByRole("heading")
    const edit = canvas.getByRole("button", { name: "Edit" })
    await expect(title.getBoundingClientRect().right).toBeLessThanOrEqual(
      edit.getBoundingClientRect().left
    )
  },
}

/**
 * A long quiet line, as the Agent's "Changes nothing until you approve" at
 * the panel's narrowest: the line gives way first, the title is never cut.
 */
export const LongMeta: Story = {
  name: "Long meta gives way",
  args: {
    title: "Agent",
    meta: "Changes nothing until you approve",
    divider: true,
    children: (
      <Button variant="ghost" size="icon-sm" aria-label="Hide panels">
        <Icon name="panel-left" />
      </Button>
    ),
  },
  parameters: { width: "panel-left" },
  play: async ({ canvas }) => {
    const title = canvas.getByRole("heading", { name: "Agent" })
    await expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth)
  },
}
