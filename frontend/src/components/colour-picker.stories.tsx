import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { ColourPicker } from "./colour-picker"

/** A pipeline's own colour, beside the swatches (Figma `374:3416`). */
const meta = {
  title: "Inputs/ColourPicker",
  component: ColourPicker,
  args: { value: "#2f7d6b", onChange: fn() },
  decorators: [
    (Story) => (
      <div className="w-54">
        <Story />
      </div>
    ),
    controlled<ComponentProps<typeof ColourPicker>>(
      "onChange",
      (_current, value: string) => ({ value })
    ),
  ],
  parameters: { width: "fit" },
} satisfies Meta<typeof ColourPicker>

export default meta
type Story = StoryObj<typeof meta>

/** A colour as it opens. */
export const Filled: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("textbox", { name: "Colour code" })
    ).toHaveValue("#2f7d6b")
  },
}

/** Close to a colour that already means something: said, never refused. */
export const Close: Story = {
  args: {
    value: "#2f6be0",
    warning: "Close to the blue of a selected line. You can still use it.",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "You can still use it."
    )
  },
}

/** A code typed by hand; one that cannot be read says why and changes nothing. */
export const Typed: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const code = canvas.getByRole("textbox", { name: "Colour code" })
    await userEvent.clear(code)
    await userEvent.type(code, "#6f4a2")
    await expect(canvas.getByText("Give a code, like #2f7d6b.")).toBeVisible()
    await userEvent.type(code, "2")
    await expect(args.onChange).toHaveBeenLastCalledWith("#6f4a22")
  },
}

/** The arrow keys move the shade and the hue. */
export const ByKeyboard: Story = {
  name: "By keyboard",
  play: async ({ canvas, userEvent, args }) => {
    canvas.getByRole("slider", { name: "Hue" }).focus()
    await userEvent.keyboard("{ArrowRight}")
    await expect(args.onChange).toHaveBeenCalledOnce()
    canvas.getByRole("slider", { name: "Shade" }).focus()
    await userEvent.keyboard("{ArrowUp}")
    await expect(args.onChange).toHaveBeenCalledTimes(2)
  },
}
