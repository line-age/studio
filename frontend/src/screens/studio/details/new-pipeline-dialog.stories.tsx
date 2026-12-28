import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor, within } from "storybook/test"

import { NewPipelineDialog } from "./new-pipeline-dialog"

/** Asks what a new pipeline is before it is made of the selected sections (Figma `708:9204`). */
const meta = {
  title: "Studio/Details/NewPipelineDialog",
  component: NewPipelineDialog,
  args: {
    open: true,
    line: "pipeline",
    from: "12 sections · 124 mi",
    moves: null,
    fields: [
      { label: "Name" },
      { label: "Owner", used: ["Harlow Gas Company"] },
      { label: "Operator", used: ["Harlow Gas Company"] },
      {
        label: "Status",
        words: [
          { value: "proposed", label: "Proposed" },
          { value: "operational", label: "In operation" },
        ],
      },
    ],
    errorOf: (label: string, text: string): string | undefined =>
      label === "Diameter" && text === "wide"
        ? "Give a number and a unit, like 12 in."
        : undefined,
    onCreate: fn(() => Promise.resolve()),
    onClose: fn(),
  },
} satisfies Meta<typeof NewPipelineDialog>

export default meta
type Story = StoryObj<typeof meta>

const dialog = async () => within(await screen.findByRole("dialog"))

/** Opened: the cursor is in Name, and it can be made with every fact Unknown. */
export const Opened: Story = {
  play: async ({ args, userEvent }) => {
    const shown = await dialog()
    await expect(shown.getByRole("textbox", { name: "Name" })).toHaveFocus()
    await userEvent.click(
      shown.getByRole("button", { name: "Create pipeline" })
    )
    await expect(args.onCreate).toHaveBeenCalledWith([])
  },
}

/** Filled in: a fact is typed or chosen, and one left empty is not sent. */
export const FilledIn: Story = {
  name: "Filled in",
  args: {
    initial: { Name: "Harlow to Dunmere trunk" },
    moves: "3 are in Pell Creek lateral now. They move.",
  },
  play: async ({ args, userEvent }) => {
    const shown = await dialog()
    await userEvent.type(
      shown.getByRole("combobox", { name: "Owner" }),
      "Harlow Gas Company"
    )
    await userEvent.click(shown.getByRole("combobox", { name: "Status" }))
    await userEvent.click(
      await screen.findByRole("option", { name: "In operation" })
    )
    await userEvent.click(
      shown.getByRole("button", { name: "Create pipeline" })
    )
    await expect(args.onCreate).toHaveBeenCalledWith([
      { attribute: "Name", value: "Harlow to Dunmere trunk" },
      { attribute: "Owner", value: "Harlow Gas Company" },
      { attribute: "Status", value: "operational" },
    ])
  },
}

/** A value that cannot be read says why, and it cannot be made until it can. */
export const CannotBeRead: Story = {
  name: "Cannot be read",
  args: {
    fields: [{ label: "Name" }, { label: "Diameter" }],
    initial: { Diameter: "wide" },
  },
  play: async () => {
    const shown = await dialog()
    await waitFor(() =>
      expect(
        shown.getByText("Give a number and a unit, like 12 in.")
      ).toBeVisible()
    )
    await expect(
      shown.getByRole("button", { name: "Create pipeline" })
    ).toBeDisabled()
  },
}

/** Not saved: it stays open with the reason and what was typed. */
export const NotSaved: Story = {
  name: "Not saved",
  args: {
    initial: { Name: "Harlow to Dunmere trunk" },
    onCreate: fn(() =>
      Promise.reject(new Error("Couldn't save. Nothing was changed."))
    ),
  },
  play: async ({ userEvent }) => {
    const shown = await dialog()
    await userEvent.click(
      shown.getByRole("button", { name: "Create pipeline" })
    )
    await expect(await shown.findByRole("alert")).toHaveTextContent(
      "Couldn't save. Nothing was changed."
    )
    await expect(shown.getByRole("textbox", { name: "Name" })).toHaveValue(
      "Harlow to Dunmere trunk"
    )
  },
}
