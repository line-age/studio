import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { CellEdit } from "./cell-edit"

/** A cell being edited where it is (Figma Cell, Editing). */
const meta = {
  title: "Studio/Table/CellEdit",
  component: CellEdit,
  decorators: [
    (Story) => (
      <table className="w-48 table-fixed">
        <tbody>
          <tr>
            <td className="h-table-row p-0 outline outline-1 -outline-offset-1 outline-primary">
              <Story />
            </td>
          </tr>
        </tbody>
      </table>
    ),
  ],
  args: {
    label: "Owner of Harlow yard to Harlow",
    fact: "Owner",
    initial: "Harlow Gas Co.",
    check: (): string | undefined => undefined,
    onSave: fn(() => Promise.resolve()),
    onCancel: fn(),
  },
} satisfies Meta<typeof CellEdit>

export default meta
type Story = StoryObj<typeof meta>

/** Typed and saved with Enter. */
export const Editing: Story = {
  play: async ({ canvas, args, userEvent }) => {
    const box = canvas.getByRole("textbox")
    await expect(box).toHaveFocus()
    await userEvent.clear(box)
    await userEvent.type(box, "Dunmere Fuel Co.{Enter}")
    await expect(args.onSave).toHaveBeenCalledWith("Dunmere Fuel Co.")
  },
}

/**
 * A size: the number, and its unit chosen beside it (the network's usual
 * one to start), the same field Details uses. A bare number saves with it.
 */
export const Diameter: Story = {
  args: {
    label: "Diameter of Harlow yard to Harlow", // words: an invented story
    fact: "Diameter", // words: an invented story
    initial: "",
    kind: { type: "quantity", units: ["in", "mm"], unit: "in" },
  },
  play: async ({ canvas, args, userEvent }) => {
    const box = canvas.getByRole("spinbutton")
    await expect(box).toHaveFocus()
    await userEvent.type(box, "50{Enter}")
    await expect(args.onSave).toHaveBeenCalledWith("50 in")
  },
}

/** A value the rules refuse: why, under the cell; Enter waits. */
export const NotValid: Story = {
  name: "Not valid",
  args: {
    initial: "Harlow Gas Co.",
    check: () => "Give a name, not a number.",
  },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.type(canvas.getByRole("textbox"), "0{Enter}")
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "Give a name, not a number."
    )
    await expect(args.onSave).not.toHaveBeenCalled()
  },
}
