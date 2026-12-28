import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { controlled } from "@/test/controlled"

import { SuggestInput } from "./suggest-input"

/** A text field that offers the values already used, such as an owner's name. */
const meta = {
  title: "Forms/SuggestInput",
  component: SuggestInput,
  args: {
    "aria-label": "Owner",
    label: "Owner",
    value: "",
    suggestions: ["Calder Valley Gas Co.", "Harlow Gas Company"],
    onValueChange: fn(),
    onKeyDown: fn(),
  },
  decorators: [
    (Story) => (
      <div className="h-40 w-60">
        <Story />
      </div>
    ),
    controlled("onValueChange", (_args, value: string) => ({ value })),
  ],
} satisfies Meta<typeof SuggestInput>

export default meta
type Story = StoryObj<typeof meta>

/** Closed: a plain field. */
export const Closed: Story = {}

/** Pressed: every value used is under it, and a press takes one. */
export const Open: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const field = canvas.getByRole("combobox", { name: "Owner" })
    await userEvent.click(field)
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2))
    await userEvent.click(
      screen.getByRole("option", { name: "Harlow Gas Company" })
    )
    await expect(args.onValueChange).toHaveBeenLastCalledWith(
      "Harlow Gas Company"
    )
    await expect(field).toHaveValue("Harlow Gas Company")
    await expect(field).toHaveFocus()
  },
}

/** Typed in: only what matches is offered, and the arrows and Enter take it. */
export const Typed: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const field = canvas.getByRole("combobox", { name: "Owner" })
    await userEvent.type(field, "harl")
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1))
    await userEvent.keyboard("{ArrowDown}{Enter}")
    await expect(field).toHaveValue("Harlow Gas Company")
    await expect(args.onKeyDown).not.toHaveBeenCalledWith(
      expect.objectContaining({ key: "Enter" })
    )
  },
}

/** The whole of one typed: the list goes; a press on the field shows them all again. */
export const TypedWhole: Story = {
  name: "Typed whole",
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole("combobox", { name: "Owner" })
    await userEvent.type(field, "Harlow Gas Company")
    await waitFor(() => expect(screen.queryByRole("option")).toBeNull())
    await userEvent.click(field)
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2))
  },
}

/** A new name: nothing matches, no list shows, and Enter is the field's own. */
export const NewName: Story = {
  name: "New name",
  play: async ({ canvas, userEvent, args }) => {
    const field = canvas.getByRole("combobox", { name: "Owner" })
    await userEvent.type(field, "Pell Creek Gas{Enter}")
    await expect(screen.queryByRole("option")).toBeNull()
    await expect(field).toHaveValue("Pell Creek Gas")
    await expect(args.onKeyDown).toHaveBeenLastCalledWith(
      expect.objectContaining({ key: "Enter" })
    )
  },
}
