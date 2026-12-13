import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { ClaimLine } from "./claim-line"

/** One claim of a fact, in a fact opened in Details (Figma `8:478`). */
const meta = {
  title: "Studio/Details/ClaimLine",
  component: ClaimLine,
  decorators: [
    controlled<React.ComponentProps<typeof ClaimLine>>("onToggle", (c) => ({
      open: !c.open,
    })),
    (Story) => (
      <div className="w-70 rounded-lg bg-band p-1.75">
        <Story />
      </div>
    ),
  ],
  args: {
    value: "16 in",
    state: "cited",
    period: "by 1947",
    sources: "7 sources",
    open: true,
    onToggle: fn(),
  },
} satisfies Meta<typeof ClaimLine>

export default meta
type Story = StoryObj<typeof meta>

/** An accepted, cited claim, open to its citations. */
export const CitedOpen: Story = {
  name: "Cited, open",
  play: async ({ canvas, userEvent, args }) => {
    const line = canvas.getByRole("button", { name: /16 in/ })
    await expect(line).toHaveAttribute("aria-expanded", "true")
    await userEvent.click(line)
    await expect(args.onToggle).toHaveBeenCalled()
    await expect(line).toHaveAttribute("aria-expanded", "false")
  },
}

/** A proposal waiting: its purple word, folded. */
export const ProposedFolded: Story = {
  name: "Proposed, folded",
  args: {
    value: "18 in",
    state: "proposed",
    period: "from 1953",
    sources: "1 source",
    open: false,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Proposed")).toBeVisible()
  },
}

/** A value a person typed: no source, said so. */
export const ByHand: Story = {
  name: "By hand",
  args: {
    value: "Calder Valley Gas Co.",
    state: "by hand",
    period: undefined,
    sources: "Entered by hand",
    open: false,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Entered by hand")).toBeVisible()
  },
}
