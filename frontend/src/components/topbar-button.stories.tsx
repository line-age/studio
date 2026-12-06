import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "./icons/icon"
import { TopbarButton } from "./topbar-button"

/** A ghost button on the dark top bar (Figma `TopbarButton`, `58:164`). */
const meta = {
  title: "Parts/TopbarButton",
  component: TopbarButton,
  args: { children: "Settings", onClick: fn() },
  decorators: [
    (Story) => (
      <div className="flex w-max bg-topbar p-2">
        <Story />
      </div>
    ),
  ],
  parameters: { width: "fit" },
} satisfies Meta<typeof TopbarButton>

export default meta
type Story = StoryObj<typeof meta>

/** Words on the bar; a press calls `onClick`. */
export const Text: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Settings" }))
    await expect(args.onClick).toHaveBeenCalledOnce()
  },
}

/** One icon, square, named for a screen reader. */
export const IconOnly: Story = {
  name: "Icon only",
  args: { kind: "icon", "aria-label": "Help", children: <Icon name="help" /> },
}

/** Keyboard focus shows the ring on the dark bar. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await expect(canvas.getByRole("button", { name: "Settings" })).toHaveFocus()
  },
}
