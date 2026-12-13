import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { barLabel, SelectionBar } from "./selection-bar"

/**
 * What is selected while several sections are, floating at the top centre
 * of the map (Figma SelectionBar, `14:1519`). Shown inside a strip of map.
 */
const meta = {
  title: "Studio/Map/SelectionBar",
  component: SelectionBar,
  args: {
    count: "3 sections selected",
    meta: "across 2 pipelines · 61 km",
    onAsk: fn(),
    onClear: fn(),
  },
  parameters: { width: "chat-wide" },
  decorators: [
    (Story) => (
      <div className="relative h-14 w-full rounded-md bg-muted">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SelectionBar>

export default meta
type Story = StoryObj<typeof meta>

/** Several sections across pipelines, with their length. */
export const Several: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Ask the Agent" }))
    await expect(args.onAsk).toHaveBeenCalled()
    await userEvent.click(canvas.getByRole("button", { name: "Clear" }))
    await expect(args.onClear).toHaveBeenCalled()
  },
}

/** Selected from the chat: the rule that made it follows. */
export const ChosenByTheChat: Story = {
  name: "Chosen by the chat",
  args: {
    count: "131 sections selected",
    meta: barLabel("in no pipeline · 412 km", "in Calder County"),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "131 sections selected in no pipeline · 412 km · in Calder County"
    )
  },
}

/** Some are on a hidden pipeline: still blue on the map, and Show. */
export const OnAHiddenPipeline: Story = {
  name: "On a hidden pipeline",
  args: { hidden: { label: "2 on a hidden pipeline", onShow: fn() } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }))
  },
}

/** A long rule is cut; the buttons always show. */
export const LongLabel: Story = {
  name: "Long label cut",
  parameters: { width: "panel-right" },
  args: {
    meta: barLabel(
      "across 2 pipelines · 61 km",
      "in Calder County, first shown by the 1937 edition"
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Clear" })).toBeVisible()
  },
}

const make = fn()

/** With the changes it can take: each opens a waiting row in the Agent. */
export const WithChanges: Story = {
  name: "With changes",
  args: {
    changes: [
      { label: "Make pipeline", onSelect: make },
      { label: "Add to a pipeline", onSelect: fn() },
      { label: "Edit selected (14)", onSelect: fn() },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Change the selection" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Make pipeline" })
    )
    await expect(make).toHaveBeenCalledOnce()
    // The menu closes on a choice; nothing is left over the map.
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  },
}
