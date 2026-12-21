import type { Meta, StoryObj } from "@storybook/react-vite"
import { Suspense, useState } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"

import { testNetwork } from "@/test/network"

import { StudioDataProvider } from "../studio-data"
import { useStudio } from "../studio-store"
import { AttachPicker } from "./attach-picker"

/**
 * Picks a pipeline or a section to attach to the message being written: what
 * the composer's attach button and "#" open. A pick attaches it and closes.
 * On the invented test network.
 */
const meta = {
  title: "Studio/Agent/AttachPicker",
  component: AttachPicker,
  args: { onClose: fn() },
  parameters: { width: "chat" },
  beforeEach: () => {
    useStudio.setState(useStudio.getInitialState(), true)
  },
  decorators: [
    function InStudio(Story) {
      const [loaded] = useState(() => Promise.resolve(testNetwork()))
      return (
        <Suspense fallback={null}>
          <StudioDataProvider network={loaded} source="fixture">
            <Story />
          </StudioDataProvider>
        </Suspense>
      )
    },
  ],
} satisfies Meta<typeof AttachPicker>

export default meta
type Story = StoryObj<typeof meta>

const box = () =>
  screen.findByRole("combobox", {
    name: "Find a section or pipeline to attach",
  })

/** Opened: Pick on the map, pipelines, then sections, the cursor in the box. */
export const Open: Story = {
  play: async () => {
    await waitFor(async () => expect(await box()).toHaveFocus())
    const north = await screen.findByRole("option", { name: /North line/ })
    // The list fades in.
    await waitFor(() => expect(north).toBeVisible())
  },
}

/** Typing narrows the list. */
export const Finding: Story = {
  play: async ({ userEvent }) => {
    await userEvent.type(await box(), "birch")
    await waitFor(() =>
      expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
        expect.stringContaining("Alder to Birch"),
        expect.stringContaining("Birch to Cedar"),
      ])
    )
  },
}

/** Nothing goes by what was typed: the list says so, repeating it. */
export const NothingFound: Story = {
  name: "Nothing found",
  play: async ({ userEvent }) => {
    await userEvent.type(await box(), "zz")
    const empty = await screen.findByText("Nothing matches “zz”.")
    await waitFor(() => expect(empty).toBeVisible())
  },
}

/** A pick attaches the thing to the message and closes the picker. */
export const Pick: Story = {
  play: async ({ userEvent, args }) => {
    await userEvent.type(await box(), "dale")
    await userEvent.click(
      await screen.findByRole("option", { name: /Dale to Elm/ })
    )
    await expect(args.onClose).toHaveBeenCalled()
    await expect(useStudio.getState().agentAttachments).toEqual([
      { pipelineId: "p-2", sectionIds: ["s-3"] },
    ])
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
  },
}

/** Pick on the map starts picking sections by clicking them, and closes. */
export const PickOnTheMap: Story = {
  name: "Pick on the map",
  play: async ({ userEvent, args }) => {
    await box()
    await userEvent.click(
      await screen.findByRole("option", { name: /Pick on the map/ })
    )
    await expect(args.onClose).toHaveBeenCalled()
    await expect(useStudio.getState().agentPicking).toBe(true)
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
  },
}
