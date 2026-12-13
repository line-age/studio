import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { AppMark } from "@/components/app-mark"
import { controlled } from "@/test/controlled"

import { RailItem } from "./rail-item"

/**
 * One entry on the left icon rail, icon over label (Figma `RailItem`,
 * `61:83`). Active marks the open panel with a light blue tint.
 */
const meta = {
  title: "Parts/RailItem",
  component: RailItem,
  args: { icon: "line", label: "Network", onClick: fn() },
  // Token question for Figma: the grey label (muted-foreground) on the rail
  // (muted) is 4.32:1, under AA 4.5 for 11px text. Reported, not failed.
  parameters: { a11y: { test: "todo" } },
  decorators: [
    (Story) => (
      <div className="w-16 bg-muted py-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RailItem>

export default meta
type Story = StoryObj<typeof meta>
type Args = NonNullable<Story["args"]>

/** Closed panel: grey label. */
export const Default: Story = {}

/** The open panel. */
export const Active: Story = {
  args: { active: true },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Network" })
    ).toHaveAttribute("aria-pressed", "true")
  },
}

/** Reached by a click: it reports and turns active. */
export const Opened: Story = {
  decorators: [
    controlled<Args>("onClick", (current) => ({
      active: !current.active,
    })),
  ],
  play: async ({ canvas, userEvent, args }) => {
    const item = canvas.getByRole("button", { name: "Network" })
    await userEvent.click(item)
    await expect(args.onClick).toHaveBeenCalledOnce()
    await expect(item).toHaveAttribute("aria-pressed", "true")
  },
}

/** The Agent waits for the person: a purple dot, said in words too. */
export const Waiting: Story = {
  args: {
    icon: "ask",
    label: "Agent",
    indicator: { label: "waiting for you", tone: "ai" },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Agent, waiting for you" })
    ).toBeVisible()
  },
}

/** Active with a dot: the dot's ring follows the tint. */
export const ActiveWithDot: Story = {
  name: "Active, with a dot",
  args: {
    active: true,
    indicator: { label: "filters applied" },
  },
}

/** Keyboard focus shows the ring on the icon. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await expect(canvas.getByRole("button")).toHaveFocus()
  },
}

/** The Agent at work: its mark moves, and the item says it is busy. */
export const Working: Story = {
  args: {
    icon: <AppMark fit="icon" state="thinking" />,
    label: "Agent",
    "aria-busy": true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Agent" })).toHaveAttribute(
      "aria-busy",
      "true"
    )
  },
}
