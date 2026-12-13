import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Composer } from "./composer"

/**
 * The Agent's message box (Figma Composer `8:919`). All words are invented.
 */
const meta = {
  title: "Parts/Composer",
  component: Composer,
  decorators: [
    (Story) => (
      <div className="w-104">
        <Story />
      </div>
    ),
  ],
  args: {
    placeholder: "Ask about anything on screen. Type # to add it.",
    onSend: fn(),
    onAttach: fn(),
  },
} satisfies Meta<typeof Composer>

export default meta
type Story = StoryObj<typeof meta>

/** Empty, with nothing to suggest: the plain placeholder. */
export const Empty: Story = {}

/** A message sends on Enter. */
export const Sends: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const box = canvas.getByRole("textbox", { name: "Message to the Agent" })
    await userEvent.type(box, "Who owned it?{Enter}")
    await expect(args.onSend).toHaveBeenCalledWith("Who owned it?")
    await expect(box).toHaveValue("")
  },
}

/** While the Agent works, send is Stop. */
export const Working: Story = {
  args: { onStop: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Stop" }))
    await expect(args.onStop).toHaveBeenCalled()
  },
}

/** While the screen loads: the box is drawn where it will be, and off. */
export const Disabled: Story = {
  args: { disabled: true, onSend: undefined, onAttach: undefined },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("textbox", { name: "Message to the Agent" })
    ).toBeDisabled()
    await expect(
      canvas.getByRole("button", { name: "Attach a section" })
    ).toBeDisabled()
    await expect(canvas.getByRole("button", { name: "Send" })).toBeDisabled()
  },
}
