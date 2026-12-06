import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { answering, onTestNetwork, testSection } from "@/test/editing-story"

import { MoveModal } from "./move-modal"

/**
 * Add to a pipeline, or move (Figma `471:17342`), on the invented test
 * network. Nothing is chosen when it opens, so one press cannot move a
 * section; Remove from a pipeline opens it on Not in a pipeline (`472:17474`).
 */
const meta = {
  title: "Studio/Editing/MoveModal",
  component: MoveModal,
  decorators: [onTestNetwork],
  parameters: { layout: "fullscreen" },
  args: { sections: [testSection("s-1")], onClose: fn() },
} satisfies Meta<typeof MoveModal>

export default meta
type Story = StoryObj<typeof meta>

const dialog = () => screen.findByRole("dialog")

/** One section in a pipeline, opened: the others to choose from, and Not in a pipeline. */
export const MoveOne: Story = {
  name: "Move one",
  play: async () => {
    const modal = await dialog()
    await expect(modal).toHaveTextContent("Move Alder to Birch")
    await expect(
      screen.getByRole("button", { name: "Move 1 section" })
    ).toBeDisabled()
  },
}

/** A section in no pipeline: the verb is Add and Not in a pipeline is not offered. */
export const AddOne: Story = {
  name: "Add one",
  args: { sections: [testSection("s-4")] },
  play: async () => {
    await expect(await dialog()).toHaveTextContent("Add Unnamed section")
    await expect(
      screen.queryByRole("radio", { name: "Not in a pipeline" })
    ).toBeNull()
  },
}

/** Several sections, from two pipelines and none. */
export const Several: Story = {
  args: {
    sections: [testSection("s-1"), testSection("s-3"), testSection("s-4")],
  },
  play: async () => {
    await expect(await dialog()).toHaveTextContent("Move 3 sections")
  },
}

/** A search that finds no pipeline says so. */
export const NothingFound: Story = {
  name: "Nothing found",
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.type(
      screen.getByRole("textbox", { name: "Find a pipeline" }),
      "zz"
    )
    await expect(
      await screen.findByText("No pipeline matches.")
    ).toBeInTheDocument()
  },
}

/** A pipeline chosen: the footer says what Save will do, and it leaves North line. */
export const Chosen: Story = {
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.click(
      screen.getByRole("radio", { name: "South line · P-002" })
    )
    await expect(
      screen.getByText("Will move 1 section to South line")
    ).toBeInTheDocument()
    await expect(
      screen.getByRole("button", { name: "Move 1 section" })
    ).toBeEnabled()
  },
}

/** Opened by Remove from the pipeline: Not in a pipeline is chosen. */
export const RemoveFromPipeline: Story = {
  name: "Remove from the pipeline",
  args: { removing: true },
  play: async () => {
    await dialog()
    await expect(
      screen.getByRole("radio", { name: "Not in a pipeline" })
    ).toBeChecked()
    await expect(
      screen.getByRole("button", { name: "Remove from pipeline" })
    ).toBeEnabled()
  },
}

/** Saving: adding a section, the action waits for store's answer. */
export const Saving: Story = {
  args: { sections: [testSection("s-4")] },
  parameters: { store: "slow" },
  beforeEach: answering("slow"),
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.click(
      screen.getByRole("radio", { name: "South line · P-002" })
    )
    await userEvent.click(screen.getByRole("button", { name: "Add 1 section" }))
    await waitFor(() =>
      expect(screen.getByRole("dialog")).toHaveTextContent("Saving")
    )
  },
}

/**
 * Not saved: the connection dropped. The reason sits above the footer and the
 * action reads Try again.
 */
export const NotSaved: Story = {
  name: "Not saved",
  args: { sections: [testSection("s-4")] },
  parameters: { store: "lost" },
  beforeEach: answering("lost"),
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.click(
      screen.getByRole("radio", { name: "South line · P-002" })
    )
    await userEvent.click(screen.getByRole("button", { name: "Add 1 section" }))
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save. Nothing was changed."
    )
    await expect(screen.getByRole("alert")).toHaveTextContent(
      "The connection dropped. Try again."
    )
    await expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeInTheDocument()
  },
}
