import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { LeftPanelContext } from "./left-panel-context"
import { HidePanels, ShowPanels } from "./panel-toggle"

/**
 * The one button that hides both side panels (at the right of the left
 * panel's header) and the one that brings them back (floating at the top
 * left of the map). The rail stays either way.
 */
const meta = {
  title: "Studio/PanelToggle",
  component: HidePanels,
  args: { onToggle: fn() },
  parameters: { width: "fit" },
  decorators: [
    (Story, { args }) => (
      <LeftPanelContext
        value={{
          panel: "pipelines",
          open: true,
          openPanel: () => {},
          togglePanel: () => {},
          toggleOpen: (args as { onToggle: () => void }).onToggle,
          shown: true,
          rightShown: true,
          keep: () => {},
        }}
      >
        <Story />
      </LeftPanelContext>
    ),
  ],
} satisfies Meta<{ onToggle: () => void }>

export default meta
type Story = StoryObj<typeof meta>

/** In the left panel's header: hides both side panels. */
export const Hide: Story = {
  render: () => <HidePanels />,
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Hide the side panels" })
    )
    await expect(args.onToggle).toHaveBeenCalledOnce()
  },
}

/** On the map, once the panels are hidden: brings them back. */
export const Show: Story = {
  render: () => <ShowPanels />,
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Show the side panels" })
    )
    await expect(args.onToggle).toHaveBeenCalledOnce()
  },
}
