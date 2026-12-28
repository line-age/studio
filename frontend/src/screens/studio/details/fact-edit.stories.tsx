import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { FactEdit } from "./fact-edit"

/** A fact's value edited in its row in Details (the click table). */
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
    kind: { type: "quantity", units: ["in", "mm"], unit: "in" },
    errorOf: (text: string): string | undefined =>
      /^0+(\.0+)?\s/.test(text.trim()) ? "Must be more than 0." : undefined,
    onSave: fn(async () => {}),
    onCancel: fn(),
  },
} satisfies Meta<typeof FactEdit>

export default meta
type Story = StoryObj<typeof meta>

/** A number fact: the number, the cursor in it, its unit beside it. */
export const Filled: Story = {
  play: async ({ canvas }) => {
    const field = canvas.getByRole("spinbutton", { name: "Diameter" })
    await expect(field).toHaveFocus()
    await expect(field).toHaveValue(12)
    await expect(
      canvas.getByRole("combobox", { name: "Unit of Diameter" })
    ).toHaveTextContent("in")
  },
}

/** A bare number saves in the unit chosen: never an error for a missing unit. */
export const Saved: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const field = canvas.getByRole("spinbutton", { name: "Diameter" })
    await userEvent.clear(field)
    await userEvent.type(field, "16{Enter}")
    await expect(args.onSave).toHaveBeenCalledWith("16 in")
  },
}

/** Another unit, picked beside the number. */
export const OtherUnit: Story = {
  name: "Other unit",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("combobox", { name: "Unit of Diameter" })
    )
    const box = canvas.getByRole("combobox", { name: "Unit of Diameter" })
    await waitFor(() =>
      expect(
        screen.getByRole("option", { name: "in" }).getBoundingClientRect().top
      ).toBeGreaterThanOrEqual(box.getBoundingClientRect().bottom)
    )
    await userEvent.click(await screen.findByRole("option", { name: "mm" }))
    const field = canvas.getByRole("spinbutton", { name: "Diameter" })
    await userEvent.clear(field)
    await userEvent.type(field, "300{Enter}")
    await expect(args.onSave).toHaveBeenCalledWith("300 mm")
  },
}

/** A value that truly cannot be: why, in plain words; Enter saves nothing. */
export const NotValid: Story = {
  name: "Not valid",
  play: async ({ canvas, userEvent, args }) => {
    const field = canvas.getByRole("spinbutton", { name: "Diameter" })
    await userEvent.clear(field)
    await userEvent.type(field, "0{Enter}")
    await waitFor(() =>
      expect(canvas.getByText("Must be more than 0.")).toBeVisible()
    )
    await expect(args.onSave).not.toHaveBeenCalled()
  },
}

/** A year fact: four digits. */
export const Year: Story = {
  args: {
    label: "Build date",
    initial: "",
    kind: { type: "year" },
    errorOf: () => undefined,
  },
  play: async ({ canvas, userEvent, args }) => {
    const field = canvas.getByRole("textbox", { name: "Build date" })
    await userEvent.type(field, "47{Enter}")
    await waitFor(() =>
      expect(canvas.getByText("Give a year, like 1947.")).toBeVisible()
    )
    await userEvent.clear(field)
    await userEvent.type(field, "1947{Enter}")
    await expect(args.onSave).toHaveBeenCalledWith("1947")
  },
}

/** A name fact: the names already used are offered as it is typed. */
export const Name: Story = {
  args: {
    label: "Operator",
    initial: "",
    kind: {
      type: "name",
      suggestions: ["Calder Valley Gas Co.", "Harlow Gas Company"],
    },
    errorOf: () => undefined,
  },
  play: async ({ canvas, userEvent, args }) => {
    const field = canvas.getByRole("combobox", { name: "Operator" })
    await userEvent.type(field, "harl")
    await userEvent.click(
      await screen.findByRole("option", { name: "Harlow Gas Company" })
    )
    await userEvent.keyboard("{Enter}")
    await expect(args.onSave).toHaveBeenCalledWith("Harlow Gas Company")
  },
}

/** A fact with fixed words: one is picked, with the year it holds from. */
export const Word: Story = {
  args: {
    label: "Status",
    initial: "Operational",
    kind: {
      type: "word",
      words: [
        { value: "operational", label: "Operational", note: "12 now" },
        { value: "decommissioned", label: "Decommissioned" },
      ],
    },
    errorOf: (_: string, since?: string): string | undefined =>
      since ? undefined : "Give the year it holds from.",
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("combobox", { name: "Status" }))
    await userEvent.click(
      await screen.findByRole("option", { name: "Decommissioned" })
    )
    await waitFor(() =>
      expect(canvas.getByText("Give the year it holds from.")).toBeVisible()
    )
    await userEvent.type(
      canvas.getByRole("textbox", { name: "Since" }),
      "1999{Enter}"
    )
    await expect(args.onSave).toHaveBeenCalledWith("decommissioned", "1999")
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
    const field = canvas.getByRole("spinbutton", { name: "Diameter" })
    await userEvent.clear(field)
    await userEvent.type(field, "16{Enter}")
    await waitFor(() =>
      expect(
        canvas.getByText("Couldn't save. Nothing was changed.")
      ).toBeVisible()
    )
  },
}

/** Saved with the button, which says how many it changes. */
export const SavedByButton: Story = {
  name: "Saved by button",
  args: { saveWords: "Save on 3 sections" },
  play: async ({ canvas, userEvent, args }) => {
    const save = canvas.getByRole("button", { name: "Save on 3 sections" })
    await expect(save).toBeDisabled()
    const field = canvas.getByRole("spinbutton", { name: "Diameter" })
    await userEvent.clear(field)
    await userEvent.type(field, "16")
    await userEvent.click(save)
    await expect(args.onSave).toHaveBeenCalledWith("16 in")
  },
}

/** Opened on an Unknown fact: nothing is wrong yet, so nothing is red. */
export const Empty: Story = {
  args: { initial: "" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("spinbutton", { name: "Diameter" })
    ).not.toHaveAttribute("aria-invalid")
    await expect(canvas.queryByText("Give a value.")).toBeNull()
    await expect(canvas.getByRole("button", { name: "Save" })).toBeDisabled()
  },
}
