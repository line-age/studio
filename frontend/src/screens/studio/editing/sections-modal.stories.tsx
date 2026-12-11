import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"

import { answering, onTestNetwork, testPipeline } from "@/test/editing-story"

import { useStudio, type SectionsDraft } from "../studio-store"
import { SectionsModal } from "./sections-modal"

/**
 * Sections of a pipeline (Figma `472:17366`), on the invented test network.
 * Find a section by code or name, or Pick on the map; Remove leaves a row
 * struck through with Undo. Nothing changes until Save. The draft is kept in
 * Studio's store (Pick on the map folds the modal and changes the same
 * draft), so each story sets it there first.
 */
const meta = {
  title: "Studio/Editing/SectionsModal",
  component: SectionsModal,
  decorators: [onTestNetwork],
  parameters: { layout: "fullscreen" },
  args: {
    pipeline: testPipeline("p-1"),
    draft: draftOf("p-1"),
    onClose: fn(),
  },
  render: (args) => <Drafted {...args} />,
} satisfies Meta<typeof SectionsModal>

export default meta
type Story = StoryObj<typeof meta>

function draftOf(
  pipelineId: string,
  add: string[] = [],
  remove: string[] = []
): SectionsDraft {
  return { kind: "sections", pipelineId, add, remove, picking: null }
}

/** The draft as the store holds it, as the screen hands it to the modal. */
function Drafted(args: ComponentProps<typeof SectionsModal>) {
  const editing = useStudio((s) => s.editing)
  const draft = editing?.kind === "sections" ? editing : args.draft
  return <SectionsModal {...args} draft={draft} />
}

/** A story's beforeEach: the store holds this draft, and none after. */
function drafting(draft: SectionsDraft) {
  return () => {
    useStudio.setState({ editing: draft })
    return () => useStudio.setState({ editing: null })
  }
}

const dialog = () => screen.findByRole("dialog")

/** Opened on North line: its two sections, each with Remove; Save waits. */
export const Opened: Story = {
  beforeEach: drafting(draftOf("p-1")),
  play: async () => {
    await expect(await dialog()).toHaveTextContent("Sections of North line")
    await expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  },
}

/** A pipeline with no sections yet says how to add one. */
export const Empty: Story = {
  args: { pipeline: testPipeline("p-3"), draft: draftOf("p-3") },
  beforeEach: drafting(draftOf("p-3")),
  play: async () => {
    await expect(await dialog()).toHaveTextContent("No sections yet.")
  },
}

/** A search that finds no section says so, never a silent field. */
export const NothingFound: Story = {
  name: "Nothing found",
  beforeEach: drafting(draftOf("p-1")),
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.type(
      screen.getByRole("combobox", { name: "Add a section: code or name" }),
      "zz"
    )
    // The window may still be opening: wait until the line can be seen.
    const empty = await screen.findByText("Nothing matches “zz”.")
    await waitFor(() => expect(empty).toBeVisible())
  },
}

/** A code typed: the sections found, those already in it greyed. */
export const Searching: Story = {
  beforeEach: drafting(draftOf("p-1")),
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.type(
      screen.getByRole("combobox", { name: "Add a section: code or name" }),
      "S-000"
    )
    await expect(
      await screen.findByRole("listbox", { name: "Sections found" })
    ).toBeInTheDocument()
  },
}

/** One added from South line and one removed: New, Will be removed, each with Undo. */
export const Changed: Story = {
  beforeEach: drafting(draftOf("p-1", ["s-3"], ["s-2"])),
  play: async () => {
    await dialog()
    await expect(
      screen.getByText("Will add 1 section and remove 1")
    ).toBeInTheDocument()
    await expect(
      screen.getAllByRole("button", { name: /^Undo / })
    ).toHaveLength(2)
  },
}

/** Saving: the action waits for store's answer. */
export const Saving: Story = {
  args: { pipeline: testPipeline("p-3"), draft: draftOf("p-3", ["s-4"]) },
  parameters: { store: "slow" },
  beforeEach: () => {
    const put = drafting(draftOf("p-3", ["s-4"]))()
    const back = answering("slow")()
    return () => {
      put()
      back()
    }
  },
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    // The action keeps the focus while it saves, so focus stays in the window.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Saving" })).toHaveFocus()
    )
  },
}

/** Not saved: the connection dropped; the reason above the footer, Try again. */
export const NotSaved: Story = {
  name: "Not saved",
  args: { pipeline: testPipeline("p-3"), draft: draftOf("p-3", ["s-4"]) },
  parameters: { store: "lost" },
  beforeEach: () => {
    const put = drafting(draftOf("p-3", ["s-4"]))()
    const back = answering("lost")()
    return () => {
      put()
      back()
    }
  },
  play: async ({ userEvent }) => {
    await dialog()
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "The connection dropped. Try again."
    )
  },
}
