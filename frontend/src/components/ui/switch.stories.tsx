import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { Switch } from "./switch"

/** shadcn's Switch, base-nova (Figma `Switch`, `58:212`). Two sizes. */
const meta = {
  title: "Inputs/Switch",
  component: Switch,
  args: {
    "aria-label": "List follows the map",
    checked: false,
    onCheckedChange: fn(),
  },
  decorators: [
    // Controlled: a switch turned on stays on.
    controlled<ComponentProps<typeof Switch>>(
      "onCheckedChange",
      (_current, checked: boolean) => ({ checked })
    ),
  ],
  parameters: { width: "fit" },
} satisfies Meta<typeof Switch>

export default meta
type Story = StoryObj<typeof meta>

/** Off. */
export const Off: Story = {}

/** On. */
export const On: Story = {
  args: { checked: true },
}

/** The small size, off and on. */
export const Small: Story = {
  render: (args) => (
    <div className="flex gap-3">
      <Switch {...args} size="sm" aria-label="Off" checked={false} />
      <Switch {...args} size="sm" aria-label="On" checked />
    </div>
  ),
}

/** A click turns it on and reports it. */
export const TurningOn: Story = {
  name: "Turning on",
  play: async ({ canvas, userEvent, args }) => {
    const control = canvas.getByRole("switch", {
      name: "List follows the map",
    })
    await userEvent.click(control)
    await expect(control).toBeChecked()
    await expect(args.onCheckedChange).toHaveBeenCalledOnce()
  },
}

/** Keyboard focus shows the ring. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await expect(
      canvas.getByRole("switch", { name: "List follows the map" })
    ).toHaveFocus()
  },
}

/** Disabled, off and on. */
export const Disabled: Story = {
  render: (args) => (
    <div className="flex gap-3">
      <Switch {...args} aria-label="Off" checked={false} disabled />
      <Switch {...args} aria-label="On" checked disabled />
    </div>
  ),
}
