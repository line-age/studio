import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { SelectionBar } from "./selection-bar"

/**
 * What is selected while several sections are, floating at the top centre
 * of the map (Figma SelectionBar, `14:1519`). Shown inside a strip of map.
 */
const meta = {
  title: "Studio/Map/SelectionBar",
  component: SelectionBar,
  args: {
    sections: "3 sections",
    onAsk: fn(),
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

/** Several sections: the count, and Ask as the one primary button. */
export const Several: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      /^3 sections selected$/
    )
    const ask = canvas.getByRole("button", {
      name: "Ask the Agent about 3 sections",
    })
    await expect(ask).toHaveTextContent("Ask")
    await userEvent.click(ask)
    await expect(args.onAsk).toHaveBeenCalled()
    // No Clear (Esc or a click on empty map clears) and no Change menu.
    await expect(canvas.queryByRole("button", { name: "Clear" })).toBeNull()
    await expect(
      canvas.queryByRole("button", { name: "Change the selection" })
    ).toBeNull()
  },
}

/** Selected from the chat: the rule that made it follows the count. */
export const ChosenByTheChat: Story = {
  name: "Chosen by the chat",
  args: { sections: "131 sections", rule: "in Calder County" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "131 sections selected in Calder County"
    )
  },
}

/** Some are on a hidden pipeline: still blue on the map, and Show. */
export const OnAHiddenPipeline: Story = {
  name: "On a hidden pipeline",
  args: { hidden: { label: "2 on a hidden pipeline", onShow: fn() } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }))
    await expect(args.hidden?.onShow).toHaveBeenCalled()
  },
}

/** A long rule is cut; Ask always shows. */
export const LongLabel: Story = {
  name: "Long label cut",
  parameters: { width: "panel-right" },
  args: { rule: "in Calder County, first shown by the 1937 edition" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Ask the Agent about 3 sections" })
    ).toBeVisible()
  },
}
