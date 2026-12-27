import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import { inStudio, type CardStoryArgs } from "@/test/studio-story"
import {
  FACT_HISTORY,
  OWNED_BY,
  PER_DIAMETER,
  SECTION_FACTS,
} from "@/test/widget-examples"

import { useStudio } from "../studio-store"
import { AgentWidget } from "./agent-widget"
import { settled } from "@/test/settled"

type Args = React.ComponentProps<typeof AgentWidget> & CardStoryArgs

/**
 * A widget the Agent sent, as the chat draws it (Figma `115:1700`): its
 * blocks, the head's Chart | Table switch, and a bar or Select that selects
 * what its tool found (`sets`); Show on map, Show all and Search for a fact
 * (Figma `122:140`); Show in History (Figma `128:429`). Inside Studio, on the
 * invented test network.
 */
const meta = {
  title: "Studio/Agent/Widgets/AgentWidget",
  component: AgentWidget,
  decorators: [inStudio()],
  parameters: { width: "chat" },
  args: {
    spec: PER_DIAMETER,
    onReport: fn(),
    onStart: fn(),
    onStop: fn(),
    onAsk: fn(),
    onDraft: fn(),
  },
} satisfies Meta<Args>

export default meta
type Story = StoryObj<Args>

/** A chart: the switch shows its numbers as a table, and back. */
export const Chart: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(
      canvas.queryByRole("button", { name: "Select 612" })
    ).toBeNull()
    await userEvent.click(canvas.getByRole("radio", { name: "Table" }))
    // The table fades in over 150 ms.
    await waitFor(() => expect(canvas.getByRole("table")).toBeVisible())
    await userEvent.click(canvas.getByRole("radio", { name: "Chart" }))
    await expect(canvas.queryByRole("table")).toBeNull()
    await settled(canvasElement)
  },
}

/** A section's facts: no switch, the blocks and where they came from. */
export const Facts: Story = {
  args: { spec: SECTION_FACTS },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(SECTION_FACTS.source)).toBeVisible()
    await expect(canvas.queryByRole("radiogroup")).toBeNull()
  },
}

/** Show on map moves the map to the section, and says so with Undo. */
export const ShowOnMap: Story = {
  name: "Show on map",
  args: { spec: SECTION_FACTS },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show on map" }))
    await expect(
      canvas.getByText("Moved the map to Pell Creek to Orrin.")
    ).toBeVisible()
    await expect(canvas.getByRole("button", { name: "Undo" })).toBeVisible()
  },
}

/**
 * Search for a fact asks the Agent for the search card it offered, as a
 * next step's press does: nothing runs and nothing is selected.
 */
export const SearchForAFact: Story = {
  name: "Search for a fact",
  args: { spec: SECTION_FACTS },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Search for Built" })
    )
    await expect(args.onAsk).toHaveBeenCalledWith("Search for Built")
    await expect(args.onStart).not.toHaveBeenCalled()
    await expect(canvas.queryByRole("button", { name: "Undo" })).toBeNull()
  },
}

/** A search with no offer could do nothing, so it is not shown. */
export const SearchWithNoOffer: Story = {
  name: "Search with no offer",
  args: {
    spec: {
      ...SECTION_FACTS,
      actions: SECTION_FACTS.actions.map((action) => ({
        ...action,
        offer: null,
      })),
    },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Show on map" })
    ).toBeVisible()
    await expect(
      canvas.queryByRole("button", { name: /Search for/ })
    ).toBeNull()
  },
}

/** Each story starts with nothing selected and the table closed. */
const nothingSelected = () => {
  useStudio.setState({ selection: new Set(), chatView: null, tableOpen: false })
}

/** Sections found by their owner: Select takes them to the selection. */
export const SelectFound: Story = {
  name: "Select found",
  args: { spec: OWNED_BY },
  beforeEach: nothingSelected,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Select 612" }))
    await expect(
      canvas.getByText(/^Selected 3 sections: owned by Harlow Gas/)
    ).toBeVisible()
    await expect(useStudio.getState().tableOpen).toBe(false)
  },
}

/** Show all selects every one found and opens the table under the map. */
export const ShowAll: Story = {
  name: "Show all",
  args: { spec: OWNED_BY },
  beforeEach: nothingSelected,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show all 612" }))
    await expect(
      canvas.getByText(/^Selected 3 sections: owned by Harlow Gas/)
    ).toBeVisible()
    await expect(useStudio.getState().tableOpen).toBe(true)
  },
}

/**
 * Who changed a fact: Show in History opens the section's History in the
 * right panel. It only opens; nothing is selected and there is no Undo.
 */
export const ShowInHistory: Story = {
  name: "Show in History",
  args: { spec: FACT_HISTORY },
  beforeEach: () => {
    nothingSelected()
    useStudio.setState({ clicked: null, rightTab: "details" })
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Show in History" })
    )
    await expect(useStudio.getState().rightTab).toBe("history")
    await expect(useStudio.getState().clicked).toEqual({
      kind: "section",
      id: "s-1",
    })
    await expect(useStudio.getState().selection.size).toBe(0)
    await expect(canvas.queryByRole("button", { name: "Undo" })).toBeNull()
  },
}

/**
 * Its tool sent the sections behind its bars: a click on a bar selects them
 * and the chat's selection line says so, with Undo.
 */
export const Selectable: Story = {
  args: {
    spec: {
      ...PER_DIAMETER,
      id: "w-selectable",
      title: "Sections by owner",
      blocks: [
        {
          kind: "bars",
          direction: "across",
          unit: "sections",
          rows: [
            { label: "Alder Gas Co.", value: 2 },
            { label: null, value: 1 },
          ],
        },
      ],
      actions: [],
      sets: { "Alder Gas Co.": ["s-1", "s-2"], Unknown: ["s-3"] },
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: /Alder Gas Co\./ })
    )
    await expect(
      canvas.getByText(
        "Selected 2 sections: Alder Gas Co. (sections by owner)."
      )
    ).toBeVisible()
    await expect(canvas.getByRole("button", { name: "Undo" })).toBeVisible()
  },
}
