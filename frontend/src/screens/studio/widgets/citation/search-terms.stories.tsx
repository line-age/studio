import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { SearchTerms } from "./search-terms"

/**
 * What a waiting search looks for, as chips to change on its card before
 * Search (Figma `592:939`). Invented data.
 */
const meta = {
  title: "Studio/Agent/Citation/SearchTerms",
  component: SearchTerms,
  parameters: { width: "chat" },
  args: {
    facts: [{ key: "owner", label: "Owner", held: false }],
    moreFacts: [
      { key: "operator", label: "Operator", held: false },
      { key: "status", label: "Build date", held: true },
    ],
    onFacts: fn(),
    years: [1947, 1950],
    yearsWords: "1947 to 1950",
    yearsNote: { text: "The last map without the line and the first with it." },
    onYears: fn(),
    towns: ["Pell Creek", "Orrin", "Harlow"],
    townsNote: { text: "Found along the line. Any one on a page is enough." },
    onTowns: fn(),
  },
} satisfies Meta<typeof SearchTerms>

export default meta
type Story = StoryObj<typeof meta>

/** As offered: a cross takes a chip off at once. */
export const Offered: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove Harlow" }))
    await expect(args.onTowns).toHaveBeenCalledWith(["Pell Creek", "Orrin"])
  },
}

/** Adding a fact: the plus lists what else can be searched for, and what is held. */
export const AddingAFact: Story = {
  name: "Adding a fact",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add a fact" }))
    const held = await screen.findByRole("menuitem", {
      name: "Build date Held",
    })
    await waitFor(() => expect(held).toBeVisible())
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Operator Unknown" })
    )
    await expect(args.onFacts).toHaveBeenCalledWith(["owner", "operator"])
  },
}

/** Adding towns: several with commas, one already there kept once; Esc leaves. */
export const AddingTowns: Story = {
  name: "Adding towns",
  play: async ({ canvas, userEvent, args, step }) => {
    const add = () => canvas.getByRole("button", { name: "Add a town" })
    await step("Esc adds nothing", async () => {
      await userEvent.click(add())
      await userEvent.type(canvas.getByLabelText("Town to add"), "Dun{Escape}")
      await expect(args.onTowns).not.toHaveBeenCalled()
    })
    await step("Enter adds them", async () => {
      await userEvent.click(add())
      await userEvent.type(
        canvas.getByLabelText("Town to add"),
        "Dunmere, Orrin{Enter}"
      )
      await expect(args.onTowns).toHaveBeenCalledWith([
        "Pell Creek",
        "Orrin",
        "Harlow",
        "Dunmere",
      ])
    })
  },
}

/** Changing the years in their row: the wrong way round is said, one year is a span. */
export const ChangingTheYears: Story = {
  name: "Changing the years",
  play: async ({ canvas, userEvent, args, step }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Change the years, 1947 to 1950" })
    )
    const from = canvas.getByLabelText("From year")
    const to = canvas.getByLabelText("To year")
    await step("Later than the end is refused", async () => {
      await userEvent.clear(from)
      await userEvent.type(from, "1955{Enter}")
      await expect(canvas.getByRole("alert")).toBeVisible()
      await expect(args.onYears).not.toHaveBeenCalled()
    })
    await step("One year is a span of one", async () => {
      await userEvent.clear(to)
      await userEvent.click(canvas.getByRole("button", { name: "Save" }))
      await expect(args.onYears).toHaveBeenCalledWith([1955, 1955])
    })
  },
}

/** Everything taken off: each row says so, with a way back. */
export const Empty: Story = {
  args: {
    facts: [],
    factsNote: { text: "Nothing to look for yet." },
    years: [],
    yearsNote: {
      text: "No years: it reads the five up to the first map that shows it.",
      back: "Back to 1947 to 1950",
      onBack: fn(),
    },
    towns: [],
    townsNote: { text: "You took Pell Creek, Orrin, Harlow off." },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add years" }))
    await userEvent.type(canvas.getByLabelText("From year"), "{Escape}")
    await expect(
      canvas.getByRole("button", { name: "Back to 1947 to 1950" })
    ).toBeVisible()
  },
}
