import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { barLabel, SelectionBar } from "./selection-bar"

/**
 * What was just selected and the way to ask the Agent about it, at the top
 * centre of the map (Figma `SelectionBar`, `172:553`). Shown here inside a
 * strip of map, since it sits over the map.
 */
const meta = {
  title: "Studio/Map/SelectionBar",
  component: SelectionBar,
  args: { label: "14 sections in 3 pipelines", onAsk: fn() },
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

/** Several sections, counted by pipeline. */
export const Several: Story = {}

/** One section goes by its name. */
export const OneSection: Story = {
  name: "One section",
  args: { label: "Alder to Birch S-0149" },
}

/** Selected from the chat: the count, then the rule that made it. */
export const ChosenByTheChat: Story = {
  name: "Chosen by the chat",
  args: {
    label: barLabel("131 sections", "in Calder County and in no pipeline"),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "131 sections · in Calder County and in no pipeline"
    )
  },
}

/** A long rule is cut; the button always shows. */
export const LongLabel: Story = {
  name: "Long label cut",
  parameters: { width: "panel-right" },
  args: {
    label: barLabel(
      "131 sections",
      "in Calder County, first shown by the 1937 edition, and in no pipeline"
    ),
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Ask the Agent" })
    ).toBeVisible()
  },
}

/** Ask the Agent hands the selection to the chat. */
export const Ask: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Ask the Agent" }))
    await expect(args.onAsk).toHaveBeenCalledOnce()
  },
}
