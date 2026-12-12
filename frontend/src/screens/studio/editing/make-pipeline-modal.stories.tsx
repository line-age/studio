import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor, within } from "storybook/test"

import { answering, onTestNetwork, testSection } from "@/test/editing-story"

import { MakePipelineModal } from "./make-pipeline-modal"

/**
 * Make pipeline (Figma `471:17383`), from sections selected, on the invented
 * test network. The name is optional: with none the pipeline reads Unknown
 * until a source gives one.
 */
const meta = {
  title: "Studio/Editing/MakePipelineModal",
  component: MakePipelineModal,
  decorators: [onTestNetwork],
  parameters: { layout: "fullscreen" },
  args: { sections: [testSection("s-4")], onClose: fn() },
} satisfies Meta<typeof MakePipelineModal>

export default meta
type Story = StoryObj<typeof meta>

const dialog = () => screen.findByRole("dialog")

/** Opened on a section in no pipeline: no name yet, and Make is ready. */
export const Opened: Story = {
  play: async () => {
    await expect(await dialog()).toHaveTextContent("Make pipeline")
    await expect(
      screen.getByText("Will make a pipeline of 1 section")
    ).toBeInTheDocument()
  },
}

/** A name typed: the footer names it. */
export const Named: Story = {
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.type(
      screen.getByRole("textbox", { name: "Name" }),
      "Calder"
    )
    await expect(
      screen.getByText("Will make a pipeline of 1 section named Calder")
    ).toBeInTheDocument()
  },
}

/** Sections already in pipelines: each says it will leave its own. */
export const LeavingOthers: Story = {
  name: "Leaving other pipelines",
  args: {
    sections: [testSection("s-1"), testSection("s-3"), testSection("s-4")],
  },
  play: async () => {
    await expect(await dialog()).toHaveTextContent(
      "S-0001 is in North line and will leave it. S-0003 is in South line and will leave it."
    )
    // Each by code and name, as the Sections window lists them.
    const listed = within(
      screen.getByRole("list", { name: "Sections" })
    ).getAllByRole("listitem")
    await expect(listed.map((row) => row.textContent)).toEqual([
      "S-0001Alder to Birch",
      "S-0003Dale to Elm",
      "S-0004Unnamed section",
    ])
  },
}

/** Saving: the action waits for store's answer. */
export const Saving: Story = {
  parameters: { store: "slow" },
  beforeEach: answering("slow"),
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.click(screen.getByRole("button", { name: "Make pipeline" }))
    await waitFor(() =>
      expect(screen.getByRole("dialog")).toHaveTextContent("Saving")
    )
  },
}

/** Not saved: the connection dropped; the reason above the footer, Try again. */
export const NotSaved: Story = {
  name: "Not saved",
  parameters: { store: "lost" },
  beforeEach: answering("lost"),
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.click(screen.getByRole("button", { name: "Make pipeline" }))
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "The connection dropped. Try again."
    )
    await expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeInTheDocument()
  },
}
