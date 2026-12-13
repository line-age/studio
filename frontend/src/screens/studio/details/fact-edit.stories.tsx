import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { FactEdit } from "./fact-edit"

/** A fact's value edited in its row in Details (the click table, `59:2462`). */
const meta = {
  title: "Studio/Details/FactEdit",
  component: FactEdit,
  decorators: [
    (Story) => (
      <div className="w-74 bg-background p-2">
        <Story />
      </div>
    ),
  ],
  args: {
    label: "Diameter",
    initial: "12 in",
    errorOf: (text: string) =>
      /^\d+(\.\d+)?\s*(in|mm)$/.test(text.trim())
        ? undefined
        : "Give the unit: in or mm.",
    onSave: fn(async () => {}),
    onCancel: fn(),
  },
} satisfies Meta<typeof FactEdit>

export default meta
type Story = StoryObj<typeof meta>

/** Open with the value that holds now, the cursor in it. */
export const Filled: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("textbox", { name: "Diameter" })
    ).toHaveFocus()
  },
}

/** A value the rules refuse: why, under the field; Enter saves nothing. */
export const NotValid: Story = {
  name: "Not valid",
  play: async ({ canvas, userEvent, args }) => {
    const field = canvas.getByRole("textbox", { name: "Diameter" })
    await userEvent.clear(field)
    await userEvent.type(field, "16{Enter}")
    await expect(canvas.getByText("Give the unit: in or mm.")).toBeVisible()
    await expect(args.onSave).not.toHaveBeenCalled()
  },
}

/** Enter saves a valid value; Esc would cancel. */
export const Saved: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const field = canvas.getByRole("textbox", { name: "Diameter" })
    await userEvent.clear(field)
    await userEvent.type(field, "16 in{Enter}")
    await expect(args.onSave).toHaveBeenCalledWith("16 in")
  },
}

/** A save that failed: the field stays open with the reason. */
export const Failed: Story = {
  args: {
    onSave: fn(async () => {
      throw new Error("Couldn't save. Nothing was changed.")
    }),
  },
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole("textbox", { name: "Diameter" })
    await userEvent.clear(field)
    await userEvent.type(field, "16 in{Enter}")
    await expect(
      await canvas.findByText("Couldn't save. Nothing was changed.")
    ).toBeVisible()
  },
}
