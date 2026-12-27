import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { FoundSet } from "./found-set"

/**
 * The Agent's answer when it changes the view or offers to (Figma section
 * 33, FoundSet `627:26727`): the same part for any rule.
 */
const meta = {
  title: "Studio/Agent/Cards/FoundSet",
  component: FoundSet,
  decorators: [
    (Story) => (
      <div className="w-104">
        <Story />
      </div>
    ),
  ],
  args: {
    line: "Selected 143 sections: in Calder County and in no group.",
    actions: [{ label: "Undo", onPress: fn() }],
  },
} satisfies Meta<typeof FoundSet>

export default meta
type Story = StoryObj<typeof meta>

/** Told to select: done at once, said in one line, with Undo. */
export const Selected: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await expect(
      canvas.getByText(
        "Selected 143 sections: in Calder County and in no group."
      )
    ).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Undo" }))
    await expect(args.actions![0].onPress).toHaveBeenCalledOnce()
  },
}

/** Part of the set is not on the screen: counted, with the way to show it. */
export const SomeHidden: Story = {
  name: "Some hidden",
  args: {
    line: "Selected 131 sections: in Calder County and in no group.",
    note: "12 more are hidden by the switch and your filters.",
    actions: [
      { label: "Show them", onPress: fn(), onPoint: fn() },
      { label: "Undo", onPress: fn() },
    ],
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(
      canvas.getByText("12 more are hidden by the switch and your filters.")
    ).toBeVisible()
    const show = canvas.getByRole("button", { name: "Show them" })
    await userEvent.hover(show)
    await expect(args.actions![0].onPoint).toHaveBeenLastCalledWith(true)
    await userEvent.unhover(show)
    await expect(args.actions![0].onPoint).toHaveBeenLastCalledWith(false)
  },
}

/** Asked, not told: no line of its own, only the word that acts, under the answer. */
export const Offered: Story = {
  args: {
    line: undefined,
    actions: [{ label: "Select these 6", onPress: fn(), onPoint: fn() }],
  },
  play: async ({ canvas, userEvent, args }) => {
    const select = canvas.getByRole("button", { name: "Select these 6" })
    await userEvent.tab()
    await expect(select).toHaveFocus()
    await expect(args.actions![0].onPoint).toHaveBeenLastCalledWith(true)
    await userEvent.keyboard("{Enter}")
    await expect(args.actions![0].onPress).toHaveBeenCalledOnce()
  },
}

/** Nothing found by two rules together: each rule alone, to select. */
export const NothingFound: Story = {
  name: "Nothing found",
  args: {
    line: "No sections found: in Calder County and first shown on the 1800 map. The selection is kept.",
    actions: [
      { label: "In Calder County: 9", onPress: fn() },
      { label: "First shown on the 1800 map: 0", onPress: fn() },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("button")).toHaveLength(2)
  },
}

/** More than three next steps are never shown: the first three are. */
export const AtMostThree: Story = {
  name: "At most three buttons",
  args: {
    actions: ["One", "Two", "Three", "Four"].map((label) => ({
      label,
      onPress: fn(),
    })),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("button")).toHaveLength(3)
    await expect(canvas.queryByRole("button", { name: "Four" })).toBeNull()
  },
}

/** A later change took its place: the line stays, grey, with no buttons. */
export const Past: Story = {
  args: {
    state: "past",
    note: "12 more are hidden by the switch.",
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
    await expect(canvas.queryByText(/12 more/)).toBeNull()
  },
}

/** The person put the view back: the line says so. */
export const Undone: Story = {
  args: { state: "undone" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Undone\.$/)).toBeVisible()
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
