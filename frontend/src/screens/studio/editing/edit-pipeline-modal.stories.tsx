import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { answering, onTestNetwork, testPipeline } from "@/test/editing-story"

import { EditPipelineModal } from "./edit-pipeline-modal"

/**
 * Edit pipeline (Figma `471:17263`): Name, Owner, Operator and a note, on
 * the invented test network. A field opens with the pipeline's value, or
 * reads Unknown.
 */
const meta = {
  title: "Studio/Editing/EditPipelineModal",
  component: EditPipelineModal,
  decorators: [onTestNetwork],
  parameters: { layout: "fullscreen" },
  args: { pipeline: testPipeline("p-1"), onClose: fn() },
} satisfies Meta<typeof EditPipelineModal>

export default meta
type Story = StoryObj<typeof meta>

const dialog = () => screen.findByRole("dialog")

/** Opened on North line: its name and owner filled in, Save waits. */
export const Opened: Story = {
  play: async () => {
    await expect(await dialog()).toHaveTextContent("Edit pipeline")
    await expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
      "North line"
    )
    await expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  },
}

/** A pipeline no source names: every field reads Unknown. */
export const UnknownName: Story = {
  name: "Unknown name",
  args: { pipeline: testPipeline("p-3") },
  play: async () => {
    await dialog()
    await expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("")
  },
}

/** An operator typed: the dot and Reset on it, and the footer says what it becomes. */
export const Changed: Story = {
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.type(
      screen.getByRole("textbox", { name: "Operator" }),
      "Birch Transmission"
    )
    await expect(
      screen.getByText("Will set Operator to Birch Transmission")
    ).toBeInTheDocument()
    await expect(
      screen.getByRole("button", { name: "Reset Operator" })
    ).toBeVisible()
    await expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
  },
}

/** Opened with values given (as the Agent's card hands them): still to check and save. */
export const Prefilled: Story = {
  args: { prefill: { Operator: "Birch Transmission" } },
  play: async () => {
    await dialog()
    await expect(screen.getByRole("textbox", { name: "Operator" })).toHaveValue(
      "Birch Transmission"
    )
  },
}

/** Saving: the action waits for store's answer. */
export const Saving: Story = {
  args: { prefill: { Operator: "Birch Transmission" } },
  parameters: { store: "slow" },
  beforeEach: answering("slow"),
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(screen.getByRole("dialog")).toHaveTextContent("Saving")
    )
  },
}

/** Not saved: the connection dropped; the reason above the footer, Try again. */
export const NotSaved: Story = {
  name: "Not saved",
  args: { prefill: { Operator: "Birch Transmission" } },
  parameters: { store: "lost" },
  beforeEach: answering("lost"),
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "The connection dropped. Try again."
    )
  },
}
