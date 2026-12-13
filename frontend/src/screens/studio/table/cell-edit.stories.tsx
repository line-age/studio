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

/** A value the rules refuse: why, under the cell; Enter waits. */
export const NotValid: Story = {
  name: "Not valid",
  args: {
    label: "Diameter of Harlow yard to Harlow", // words: an invented story
    initial: "12",
    check: () => "Give the unit: in or mm.",
  },
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "Not valid. Give the unit: in or mm."
    )
    await userEvent.type(canvas.getByRole("textbox"), "0{Enter}")
    await expect(args.onSave).not.toHaveBeenCalled()
  },
}
