import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor, within } from "storybook/test"

import { useHelp } from "./help/help-store"
import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"
import { loadSectionTable } from "./table/table-code"

type Canvas = ReturnType<typeof within>

const table = (canvas: Canvas) => canvas.findByRole("region", { name: "Table" })

/**
 * The whole screen on the invented sample, one story per state a person
 * reaches first. To see how the regions sit together, and to start a sketch
 * from. What the screen does with its data is tested beside it, not here.
 * The map is drawn only where a Mapbox token is set.
 */
const meta = {
  title: "Studio/Screen/StudioScreen",
  component: StudioScreen,
  parameters: { width: "screen", layout: "fullscreen" },
  beforeEach: async () => {
    await loadSectionTable()
    const { href } = window.location
    localStorage.clear()
    useStudio.setState(useStudio.getInitialState(), true)
    useCamera.setState(useCamera.getInitialState(), true)
    // Seen: the first-visit tour would cover the screen.
    useHelp.setState({ ...useHelp.getInitialState(), seen: true }, true)
    // The screen keeps its view in the address; the next story starts clean.
    return () => window.history.replaceState(null, "", href)
  },
} satisfies Meta<typeof StudioScreen>

export default meta
type Story = StoryObj<typeof meta>

/** As it opens: the list and the map. */
export const Opened: Story = {
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole("navigation", { name: "Network" })
    ).toBeVisible()
  },
}

/** The table open, and a pipeline chosen in the list. */
export const PipelineChosen: Story = {
  name: "Pipeline chosen",
  play: async ({ canvas, userEvent }) => {
    // The list is in once the network is; the frame before it takes no press.
    const pipeline = await canvas.findByRole("button", {
      name: /^Calder Valley, \d+ sections$/,
    })
    const bar = canvas.getByRole("group", { name: "Map bar" })
    await userEvent.click(within(bar).getByRole("button", { name: "Table" }))
    await userEvent.click(pipeline)
    await waitFor(async () =>
      expect(await table(canvas)).toHaveTextContent("Pipeline is Calder Valley")
    )
  },
}

/** One section read in Details. */
export const SectionRead: Story = {
  name: "Section read",
  play: async (context) => {
    await PipelineChosen.play?.(context)
    const { canvas, userEvent } = context
    await userEvent.click(
      await within(await table(canvas)).findByText("Calder Jct to Wexley")
    )
    const details = await canvas.findByRole("complementary", {
      name: "Details",
    })
    await expect(
      await within(details).findByRole("heading", {
        name: "Calder Jct to Wexley",
      })
    ).toBeVisible()
  },
}

/** What became known of the section, and when. */
export const History: Story = {
  play: async (context) => {
    await SectionRead.play?.(context)
    const { canvas, userEvent } = context
    await userEvent.click(canvas.getByRole("tab", { name: "History" }))
    await expect(canvas.getByRole("tab", { name: "History" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
  },
}

/** The Agent open beside the section. */
export const WithTheAgent: Story = {
  name: "With the Agent",
  play: async (context) => {
    await SectionRead.play?.(context)
    const { canvas, userEvent } = context
    await userEvent.click(canvas.getByRole("button", { name: /^Agent/ }))
    await expect(
      await canvas.findByRole("complementary", { name: "Agent" })
    ).toBeVisible()
  },
}
