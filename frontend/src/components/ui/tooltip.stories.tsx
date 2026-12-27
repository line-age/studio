import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, screen, waitFor } from "storybook/test"

import { Icon } from "@/components/icons/icon"

import { Button } from "./button"
import { Kbd } from "./kbd"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip"

/**
 * shadcn's Tooltip, base-nova (no Figma component yet: Figma open item 5).
 * Studio uses it on the filter icon, the filter chips and "List follows the
 * map". The provider is in the preview decorator, as in the app.
 */
const meta = {
  title: "Menus and pop-ups/Tooltip",
  component: Tooltip,
  parameters: { width: "fit" },
} satisfies Meta<typeof Tooltip>

export default meta
type Story = StoryObj<typeof meta>

/** Closed: only the trigger shows. */
export const Closed: Story = {
  render: () => (
    <Tooltip>
      <TooltipTrigger
        render={<Button variant="ghost" size="icon" aria-label="Filters" />}
      >
        <Icon name="filter" />
      </TooltipTrigger>
      <TooltipContent>Filters</TooltipContent>
    </Tooltip>
  ),
}

/** Keyboard focus on the trigger opens it. */
export const OpenOnFocus: Story = {
  name: "Open on focus",
  render: Closed.render,
  play: async ({ userEvent }) => {
    await userEvent.tab()
    await waitFor(async () =>
      expect(await screen.findByText("Filters")).toBeVisible()
    )
  },
}

/** Open, with a shortcut key beside the words. */
export const WithShortcut: Story = {
  name: "With shortcut",
  render: () => (
    <div className="pt-10">
      <Tooltip defaultOpen>
        <TooltipTrigger render={<Button variant="outline" />}>
          Ask
        </TooltipTrigger>
        <TooltipContent>
          Ask the Agent <Kbd>A</Kbd>
        </TooltipContent>
      </Tooltip>
    </div>
  ),
}

/** Long words wrap at the tooltip's widest. */
export const LongText: Story = {
  name: "Long text",
  render: () => (
    <div className="pt-16">
      <Tooltip defaultOpen>
        <TooltipTrigger render={<Button variant="outline" />}>
          List follows the map
        </TooltipTrigger>
        <TooltipContent>
          While on, the list shows only the sections in view on the map, and its
          header says how many of all of them that is.
        </TooltipContent>
      </Tooltip>
    </div>
  ),
}
