import type { Meta, StoryObj } from "@storybook/react-vite"
import { Suspense, useState } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"

import { testNetwork } from "@/test/network"

import { StudioDataProvider } from "../studio-data"
import { PipelineFactRow } from "./pipeline-fact-row"

/**
 * A section's Pipeline row in Details: which pipeline it is in, and the
 * picker its field opens to move it, take it out or, for several, make a
 * new pipeline of them. On the invented test network.
 */
const meta = {
  title: "Studio/Details/PipelineFactRow",
  component: PipelineFactRow,
  parameters: { width: "panel-right" },
  args: {
    value: <span className="type-label text-link">North line</span>,
    current: "p-1",
    count: 1,
    name: "Alder to Birch",
    onPick: fn(),
  },
  decorators: [
    function InStudio(Story) {
      const [loaded] = useState(() => Promise.resolve(testNetwork()))
      return (
        <Suspense fallback={null}>
          <StudioDataProvider network={loaded} source="fixture">
            <div className="w-74 bg-background p-2">
              <Story />
            </div>
          </StudioDataProvider>
        </Suspense>
      )
    },
  ],
} satisfies Meta<typeof PipelineFactRow>

export default meta
type Story = StoryObj<typeof meta>

/** In a pipeline: its name, and the field's Change. */
export const InAPipeline: Story = {
  name: "In a pipeline",
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("North line")).toBeVisible()
  },
}

/** In none. */
export const InNone: Story = {
  name: "In no pipeline",
  args: {
    value: (
      <span className="type-label text-muted-foreground">In no pipeline</span>
    ),
    current: null,
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("In no pipeline")).toBeVisible()
  },
}

/** Opened: "Not in a pipeline" first, the current one ticked; a pick moves it. */
export const Picking: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      await canvas.findByRole("button", {
        name: "Change the pipeline of Alder to Birch",
      })
    )
    const choices = await screen.findByRole("list", { name: "Choices" })
    await expect(choices.querySelector("li")).toHaveTextContent(
      "Not in a pipeline"
    )
    await userEvent.click(
      await screen.findByRole("button", { name: "South line" })
    )
    await expect(args.onPick).toHaveBeenCalledWith({
      kind: "pipeline",
      pipelineId: "p-2",
    })
    await waitFor(() => expect(screen.queryByRole("list")).toBeNull())
  },
}

/** Several sections: a new pipeline of them heads the picker; a press starts it, by the name typed. */
export const SeveralNew: Story = {
  name: "Several: a new pipeline",
  args: {
    value: (
      <span className="type-label text-muted-foreground">2 pipelines</span>
    ),
    current: null,
    count: 3,
    name: "3 sections",
    onNew: fn(),
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      await canvas.findByRole("button", {
        name: "Change the pipeline of 3 sections",
      })
    )
    await userEvent.type(
      await screen.findByRole("searchbox", { name: "Pipeline of 3 sections" }),
      "East spur"
    )
    await userEvent.click(
      screen.getByRole("button", {
        name: "New pipeline “East spur” from these 3",
      })
    )
    await expect(args.onNew).toHaveBeenCalledWith("East spur")
    await expect(args.onPick).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole("list")).toBeNull())
  },
}
