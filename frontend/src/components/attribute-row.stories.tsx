import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { AttributeRow } from "./attribute-row"

/** One claim row of a section in the right panel (Figma `AttributeRow`). */
const meta = {
  title: "Parts/AttributeRow",
  component: AttributeRow,
  decorators: [
    (Story) => (
      <div className="w-90 bg-background" role="tree" aria-label="Claims">
        <Story />
      </div>
    ),
  ],
  args: {
    role: "treeitem",
    label: "Diameter",
    value: "12 in",
    sources: 2,
  },
} satisfies Meta<typeof AttributeRow>

export default meta
type Story = StoryObj<typeof meta>

/** A cited value with how many sources cite it. */
export const Known: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("treeitem")).toHaveTextContent(
      "Diameter12 inCited by2sources"
    )
  },
}

/** No accepted, cited claim: the orange word, never a blank. */
export const Unknown: Story = {
  args: { value: null, sources: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
  },
}

/** A value that holds for a period: the period muted after it, apart from the name. */
export const WithPeriod: Story = {
  name: "With period",
  args: { label: "Owner", value: "Alder Gas Co.", period: "by 1931" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Alder Gas Co.")).toBeVisible()
    await expect(canvas.getByText("by 1931")).toBeVisible()
    // When both fit, the row keeps its one-line height.
    await expect(canvas.getByRole("treeitem").offsetHeight).toBe(32)
  },
}

/**
 * The left list's width (300 px, rows indented as there): a name and its
 * period that do not fit on one line each get their own, and neither is cut.
 */
export const NarrowWithPeriod: Story = {
  name: "Narrow, with period",
  decorators: [
    (Story) => (
      <div className="w-75">
        <Story />
      </div>
    ),
  ],
  args: {
    label: "Owner",
    value: "Alder Gas Co.",
    period: "by 1931",
    sources: 1,
    className: "pl-13.5",
  },
  play: async ({ canvas }) => {
    for (const text of ["Alder Gas Co.", "by 1931"]) {
      const el = canvas.getByText(text)
      await expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth)
    }
  },
}

/**
 * The left list's width with a long period and the warning mark: the period
 * breaks between its words and never runs under the source count.
 */
export const NarrowLongPeriod: Story = {
  name: "Narrow, long period",
  decorators: NarrowWithPeriod.decorators,
  args: {
    label: "Name",
    value: "Calder line",
    period: "between 1929 and 1935",
    notice:
      "Sources disagree: Calder line and Harlow line hold for the same years.",
    sources: 1,
    className: "pl-13.5",
  },
  play: async ({ canvas }) => {
    const period = canvas.getByText("between 1929 and 1935")
    const count = canvas.getByText("Cited by").parentElement!
    await expect(period.getBoundingClientRect().right).toBeLessThanOrEqual(
      count.getBoundingClientRect().left
    )
  },
}

/** A value longer than the whole line is cut; the period stays whole, under it. */
export const LongValueWithPeriod: Story = {
  name: "Long value with period",
  args: {
    label: "Owner",
    value:
      "Example Natural Gas Transmission Company of the Northern Plains; Sample Fuel Co.",
    period: "from 1936",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("from 1936")).toBeVisible()
  },
}

/** A proposal waits on the claim: the purple badge before the source count. */
export const Proposal: Story = {
  args: { proposals: 1 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("1 proposal")).toBeVisible()
  },
}

/** The sources are still being read: their place pulses, the value shows. */
export const Loading: Story = {
  args: { sourcesLoading: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Reading sources")).toBeVisible()
    await expect(canvas.getByText("12 in")).toBeVisible()
  },
}

/** The row chosen in the panel: the blue edge and tint. */
export const Selected: Story = {
  args: { selected: true, "aria-selected": true },
}

/** A value too long for the row is cut; the count stays. */
export const LongValue: Story = {
  name: "Long value",
  args: {
    label: "Owner",
    value:
      "Example Natural Gas Transmission Company of the Northern Plains; Sample Fuel Co.",
  },
}

/** Two sources disagree: the latest value, then the warning icon, which says why. */
export const Marked: Story = {
  args: {
    value: "8 in",
    notice:
      "Sources disagree: 8 in and 10 in. A section has one size for its whole life.",
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", {
        name: "Sources disagree: 8 in and 10 in. A section has one size for its whole life.",
      })
    ).toBeVisible()
  },
}

/** Marked with a proposal waiting: value, icon, badge, source count, in that order. */
export const MarkedWithProposal: Story = {
  name: "Marked with a proposal",
  args: {
    value: "8 in",
    proposals: 1,
    notice:
      "Sources disagree: 8 in and 10 in. A section has one size for its whole life.",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("treeitem")).toHaveTextContent(
      "Diameter8 in1 proposalCited by2sources"
    )
  },
}

/** A long value is cut; the icon after it never is. */
export const LongValueMarked: Story = {
  name: "Long value, marked",
  args: {
    label: "Operator",
    value:
      "Example Natural Gas Transmission Company of the Northern Plains Division",
    notice:
      "Sources disagree: Example Natural Gas Transmission Company and Sample Fuel Co. hold for the same years.",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("img")).toBeVisible()
  },
}

/**
 * A row that opens something (its fact window) reacts to the pointer, and a
 * press opens it (plan 008, 2.5). The hover colour hangs on `data-opens`.
 */
export const Opens: Story = {
  args: { onOpen: fn() },
  play: async ({ args, canvas, userEvent }) => {
    const row = canvas.getByRole("treeitem")
    await expect(row).toHaveAttribute("data-opens")
    await userEvent.click(row)
    await expect(args.onOpen).toHaveBeenCalledOnce()
  },
}

/**
 * A row that opens nothing does not react to the pointer: lighting up
 * promises a press that does nothing (plan 008, 2.5; B19).
 */
export const OpensNothing: Story = {
  name: "Opens nothing",
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("treeitem")).not.toHaveAttribute("data-opens")
  },
}
