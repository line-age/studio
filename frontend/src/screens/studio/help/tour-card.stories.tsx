import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import { HELP_STEPS } from "./steps"
import { TourCard } from "./tour-card"

/** The tour's own words, so a story never drifts from the tour. */
const step = (index: number) => ({
  index,
  title: HELP_STEPS[index].title,
  body: HELP_STEPS[index].body,
})
const LAST = HELP_STEPS.length - 1

/**
 * One step of the Help tour (Figma `TourCard`, `201:601`): what the
 * highlighted area is and how to move on. The first step has no Back; the
 * last ends with Done and has no Skip. Placed at the top left here; on the
 * screen it sits beside the area it explains.
 */
const meta = {
  title: "Studio/Help/TourCard",
  component: TourCard,
  args: {
    ...step(1),
    count: HELP_STEPS.length,
    style: { top: 12, left: 12 },
    onNext: fn(),
    onBack: fn(),
    onSkip: fn(),
  },
} satisfies Meta<typeof TourCard>

export default meta
type Story = StoryObj<typeof meta>

const buttons = (canvas: { getAllByRole: (r: "button") => HTMLElement[] }) =>
  canvas.getAllByRole("button").map((b) => b.textContent)

/** A step in the middle: Skip, Back and Next. */
export const Middle: Story = {
  play: async ({ canvas }) => {
    await expect(buttons(canvas)).toEqual(["Skip", "Back", "Next"])
  },
}

/** The first step: nothing to go back to. */
export const First: Story = {
  args: step(0),
  play: async ({ canvas }) => {
    await expect(buttons(canvas)).toEqual(["Skip", "Next"])
  },
}

/** The last step: Done, and no Skip. */
export const Last: Story = {
  args: step(LAST),
  play: async ({ canvas }) => {
    await expect(buttons(canvas)).toEqual(["Back", "Done"])
  },
}

/** Focus lands on Next, so Enter moves on. */
export const MovingOn: Story = {
  name: "Moving on",
  play: async ({ canvas, userEvent, args }) => {
    const next = canvas.getByRole("button", { name: "Next" })
    await waitFor(() => expect(next).toHaveFocus())
    await userEvent.keyboard("{Enter}")
    await expect(args.onNext).toHaveBeenCalledOnce()
  },
}

/** Skip ends the tour. */
export const Skipping: Story = {
  play: async ({ canvas, userEvent, args }) => {
    // The card gives Next the focus a frame after it shows. Wait for that
    // first, or it can land after the click and take the focus back from Skip.
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Next" })).toHaveFocus()
    )
    const skip = canvas.getByRole("button", { name: "Skip" })
    await userEvent.click(skip)
    await expect(args.onSkip).toHaveBeenCalledOnce()
    await waitFor(() => expect(skip).toHaveFocus())
  },
}
