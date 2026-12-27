import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { inStudio, type CardStoryArgs } from "@/test/studio-story"

import { AgentChangeCard } from "./agent-change-card"

/**
 * A change asked for in words, as the chat shows it (Figma section 28, board
 * A uses 1 and 2, board B states), on the invented test network: North line
 * holds Alder to Birch and Birch to Cedar; Unnamed section is in no pipeline.
 */
type Args = React.ComponentProps<typeof AgentChangeCard> & CardStoryArgs

const meta = {
  title: "Studio/Agent/Cards/ChangeCard",
  component: AgentChangeCard,
  decorators: [inStudio()],
  // The grey block's colours: a token question for Figma (see DecisionCard).
  parameters: { a11y: { test: "todo" } },
  args: {
    title: "Add Unnamed section to North line",
    offer: {
      id: "offer-1",
      kind: "add",
      section_ids: ["s-4"],
      pipeline_id: "p-1",
      left_out: [],
      basis: [{ section_id: "s-4", pipeline_id: null }],
    },
    onReport: fn(),
    onStart: fn(),
    onStop: fn(),
    onAsk: fn(),
    onDraft: fn(),
  },
} satisfies Meta<Args>

export default meta
type Story = StoryObj<Args>

/** The clock a story reads, so its Done line and screenshot are the same every run. */
const AT = new Date("2026-11-23T14:02:00").getTime()

function fixedClock() {
  const RealDate = Date
  class FixedDate extends RealDate {
    constructor(...args: ConstructorParameters<typeof Date>) {
      super(...((args.length > 0 ? args : [AT]) as [number]))
    }
    static now() {
      return AT
    }
  }
  globalThis.Date = FixedDate as DateConstructor
  return () => {
    globalThis.Date = RealDate
  }
}

/** Waiting for a press; Approve makes it and a done line says Saved. */
export const Waiting: Story = {
  beforeEach: fixedClock,
  play: async ({ canvas, userEvent, args, step }) => {
    await step("Approve makes it, as the menu would", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "Approve" }))
      await expect(await canvas.findByText("Saved")).toBeVisible()
      await expect(args.onReport).toHaveBeenCalledWith(
        "offer-1",
        "done",
        expect.stringMatching(/^Unnamed section is in North line\./)
      )
    })
  },
}

/** Declined: a grey done line, nothing changed. */
export const Declined: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Decline" }))
    await expect(args.onReport).toHaveBeenCalledWith(
      "offer-1",
      "declined",
      undefined
    )
    await expect(canvas.getByText(/^Declined · /)).toBeVisible()
  },
}

/** Out of date: what it showed is no longer true, so nothing is written. */
export const OutOfDate: Story = {
  name: "Out of date",
  args: {
    title: "Add Dale to Elm to North line",
    offer: {
      id: "offer-2",
      kind: "add",
      section_ids: ["s-3"],
      pipeline_id: "p-1",
      left_out: [],
      basis: [{ section_id: "s-3", pipeline_id: null }],
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Approve" }))
    await expect(
      await canvas.findByText(/was moved to South line after this was offered/)
    ).toBeVisible()
    await expect(canvas.queryByRole("button", { name: /Approve/ })).toBeNull()
  },
}

/** Done, as the thread holds it for everyone: who and when, and Show on map. */
export const Done: Story = {
  args: {
    outcome: {
      state: "done",
      detail: "Unnamed section is in North line. By you, 23 Nov 2026, 14:02.",
    },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Show on map" })
    ).toBeVisible()
  },
}

/** Failed: the reason and Try again. */
export const Failed: Story = {
  args: {
    outcome: {
      state: "failed",
      detail: "Unnamed section belongs to another network.",
    },
  },
}

/** While the Agent works nothing can be pressed. */
export const Busy: Story = {
  args: { busy: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Approve" })).toBeDisabled()
  },
}

/** Make a pipeline, named, with a section that moves. */
export const MakePipeline: Story = {
  name: "Make pipeline",
  args: {
    title: "Make a pipeline of 2 sections, named Calder",
    offer: {
      id: "offer-3",
      kind: "make",
      section_ids: ["s-4", "s-3"],
      name: "Calder",
      left_out: [],
      note: "Dale to Elm is in South line now. It moves.",
      basis: [
        { section_id: "s-4", pipeline_id: null },
        { section_id: "s-3", pipeline_id: "p-2" },
      ],
    },
  },
}

/** Your edit: a typed diameter, saved as the Edit window saves it. */
export const YourEdit: Story = {
  name: "Your edit",
  args: {
    title: "Set the diameter of Unnamed section",
    offer: {
      id: "offer-4",
      kind: "edit",
      section_ids: ["s-4"],
      attribute: "diameter",
      value: "16 in",
      left_out: [],
      basis: [{ section_id: "s-4", pipeline_id: null }],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Entered by hand/)).toBeVisible()
  },
}
