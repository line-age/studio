import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { ListHeader } from "./list-header"

/**
 * Column head above a list or tree (Figma `ListHeader`, `61:113`): a select
 * all box, the label that sorts, and a quiet note on the right.
 */
const meta = {
  title: "Parts/ListHeader",
  component: ListHeader,
  args: { label: "Pipeline" },
} satisfies Meta<typeof ListHeader>

export default meta
type Story = StoryObj<typeof meta>

/** A label with an empty box. */
export const Default: Story = {}

/** Nothing in the list can be selected: no box. */
export const NoBox: Story = {
  name: "No box",
  args: { selection: null },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[aria-hidden]")).toBeNull()
  },
}

/** Sorted, the label a button that reverses the order. */
export const Sortable: Story = {
  args: {
    sorted: "ascending",
    sortLabel: "Pipeline, in list order. Reverse the list",
    onSort: fn(),
    trailing: "Progress",
  },
  decorators: [
    controlled<ComponentProps<typeof ListHeader>>("onSort", (current) => ({
      sorted: current.sorted === "descending" ? "ascending" : "descending",
      sortLabel:
        current.sorted === "descending"
          ? "Pipeline, in list order. Reverse the list"
          : "Pipeline, reversed. Put the list back in order",
    })),
  ],
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", {
        name: "Pipeline, in list order. Reverse the list",
      })
    )
    await expect(args.onSort).toHaveBeenCalledOnce()
    await expect(
      canvas.getByRole("button", {
        name: "Pipeline, reversed. Put the list back in order",
      })
    ).toBeVisible()
  },
}

/** Some sections selected, as the right panel heads its sections. */
export const SomeSelected: Story = {
  name: "Some selected",
  args: {
    label: "Sections",
    trailing: "2 of 5 selected",
    selection: "indeterminate",
    selectionLabel: "Select all sections",
    onSelectionChange: fn(),
  },
  parameters: { width: "panel-right" },
  decorators: [
    controlled<ComponentProps<typeof ListHeader>>(
      "onSelectionChange",
      (current) => ({
        selection: current.selection === "checked" ? "unchecked" : "checked",
        trailing:
          current.selection === "checked"
            ? "0 of 5 selected"
            : "5 of 5 selected",
      })
    ),
  ],
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("checkbox", { name: "Select all sections" })
    ).toHaveAttribute("aria-checked", "mixed")
  },
}

/** Reached by ticking the box: every section selected. */
export const AllSelected: Story = {
  name: "All selected",
  args: SomeSelected.args,
  parameters: SomeSelected.parameters,
  decorators: SomeSelected.decorators,
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("checkbox", { name: "Select all sections" })
    )
    await expect(args.onSelectionChange).toHaveBeenCalledOnce()
    await expect(canvas.getByRole("checkbox")).toBeChecked()
    await expect(canvas.getByText("5 of 5 selected")).toBeVisible()
  },
}
