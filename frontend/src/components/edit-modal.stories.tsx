import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Input } from "@/components/ui/input"

import {
  EditModal,
  EditModalBody,
  EditModalField,
  EditModalFooter,
  EditModalHeader,
  type EditModalFailure,
} from "./edit-modal"

/**
 * The modal every change opens (Figma section 20, rules `472:17520`): the
 * verb and the thing, fields one per row, what Save will do, Cancel and the
 * action with its count.
 */
const meta = {
  title: "Parts/EditModal",
  component: EditModal,
  args: { open: true, onOpenChange: fn(), onSubmit: fn(), children: null },
} satisfies Meta<typeof EditModal>

export default meta
type Story = StoryObj<typeof meta>

function Form({
  summary,
  saving,
  failure,
  error,
}: {
  summary?: string
  saving?: boolean
  failure?: EditModalFailure
  error?: string
}) {
  return (
    <>
      <EditModalHeader title="Edit pipeline" meta="P-0012 · 6 sections" />
      <EditModalBody>
        <EditModalField id="story-name" label="Name" error={error}>
          <Input
            id="story-name"
            defaultValue="Calder Valley"
            aria-invalid={!!error}
          />
        </EditModalField>
        <EditModalField id="story-owner" label="Owner">
          <Input id="story-owner" defaultValue="Alder Gas Co." />
        </EditModalField>
      </EditModalBody>
      <EditModalFooter
        summary={summary}
        action="Save"
        ready={!!summary && !error}
        saving={saving}
        failure={failure}
      />
    </>
  )
}

/** Opened, nothing changed: the action waits and the footer says so. */
export const NoChanges: Story = {
  args: { children: <Form /> },
  play: async () => {
    // The modal fades in: wait for it to show, not only to be there.
    await waitFor(() =>
      expect(screen.getByText("No changes yet")).toBeVisible()
    )
    await expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  },
}

/** Something changed: the footer says what Save will do; Save submits. */
export const Changed: Story = {
  args: { children: <Form summary="Will update Name and Owner" /> },
  play: async ({ args, userEvent }) => {
    await userEvent.click(await screen.findByRole("button", { name: "Save" }))
    await expect(args.onSubmit).toHaveBeenCalledOnce()
  },
}

/**
 * Every edit window shares two edges (plan 008, 3.4): the title, each label
 * and the footer's words start at one left edge; each field and the action
 * end at one right edge. Measured once the dialog has finished growing in.
 */
export const Edges: Story = {
  args: { children: <Form summary="Will update Name" /> },
  play: async () => {
    const dialog = await screen.findByRole("dialog")
    await waitFor(() =>
      expect(Math.round(dialog.getBoundingClientRect().width)).toBe(480)
    )
    const left = (element: Element) =>
      Math.round(element.getBoundingClientRect().left)
    const right = (element: Element) =>
      Math.round(element.getBoundingClientRect().right)

    const title = screen.getByRole("heading", { name: "Edit pipeline" })
    const label = screen.getByText("Name", { selector: "label" })
    const summary = screen.getByText("Will update Name")
    await expect([left(label), left(summary)]).toEqual([
      left(title),
      left(title),
    ])

    const field = screen.getByRole("textbox", { name: "Name" })
    const save = screen.getByRole("button", { name: "Save" })
    await expect(right(save)).toBe(right(field))
  },
}

/**
 * A field changed from what it opened with: a dot after its label in the
 * primary blue, as Figma draws it (section 38, board A), not the faint focus
 * ring colour.
 */
export const ChangedField: Story = {
  args: {
    children: (
      <>
        <EditModalHeader title="Edit pipeline" meta="P-0012 · 6 sections" />
        <EditModalBody>
          <EditModalField id="story-changed" label="Name" changed>
            <Input id="story-changed" defaultValue="Calder Valley main" />
          </EditModalField>
        </EditModalBody>
        <EditModalFooter
          summary="Will set Name to Calder Valley main"
          action="Save"
          ready
        />
      </>
    ),
  },
  play: async () => {
    const label = await screen.findByText("Name", { selector: "label" })
    const dot = label.querySelector("span[aria-hidden='true']")
    await expect(dot).not.toBeNull()
    const primary = getComputedStyle(document.documentElement)
      .getPropertyValue("--primary")
      .trim()
    const probe = document.createElement("span")
    probe.style.color = primary
    document.body.append(probe)
    const want = getComputedStyle(probe).color
    probe.remove()
    await expect(getComputedStyle(dot as Element).backgroundColor).toBe(want)
  },
}

/**
 * A long summary wraps under its own width: the modal keeps its width and
 * every word of what Save will do is read, none cut off (plan 008, 1.11; A16).
 */
export const LongSummary: Story = {
  args: {
    children: (
      <Form summary="Will make a pipeline of 12 sections named Calder Valley and Harlow Brecken extension" />
    ),
  },
  play: async () => {
    const dialog = await screen.findByRole("dialog")
    const summary = screen.getByText(/^Will make a pipeline/)
    const save = screen.getByRole("button", { name: "Save" })
    await waitFor(() => expect(save).toBeVisible())
    // Measured once the dialog has finished growing in.
    await waitFor(() =>
      expect(Math.round(dialog.getBoundingClientRect().width)).toBe(480)
    )
    await expect(save.getBoundingClientRect().right).toBeLessThanOrEqual(
      dialog.getBoundingClientRect().right
    )
    await expect(summary.scrollWidth).toBeLessThanOrEqual(summary.clientWidth)
    await expect(summary.getBoundingClientRect().height).toBeGreaterThan(
      parseFloat(getComputedStyle(summary).lineHeight)
    )
  },
}

/** A field breaks a rule: its words under it, and Save waits. */
export const Invalid: Story = {
  args: {
    children: <Form summary="Will update Name" error="Give a value." />,
  },
  play: async () => {
    // The dialog fades in: wait for it, not for the first frame.
    await waitFor(() => expect(screen.getByText("Give a value.")).toBeVisible())
    await expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    // The rule's words start where the field does, not beside it. Measured
    // once the dialog has finished growing in.
    const words = screen.getByText("Give a value.")
    const field = screen.getByRole("textbox", { name: "Name" })
    await waitFor(() =>
      expect(
        Math.round(
          words.getBoundingClientRect().left +
            parseFloat(getComputedStyle(words).paddingLeft) -
            field.getBoundingClientRect().left
        )
      ).toBe(0)
    )
  },
}

/** Saving: it reads Saving and nothing can be pressed. */
export const Saving: Story = {
  args: { children: <Form summary="Will update Name" saving /> },
  play: async () => {
    // Unavailable, not disabled: it keeps the focus it was pressed with.
    await expect(
      await screen.findByRole("button", { name: "Saving" })
    ).toHaveAttribute("aria-disabled", "true")
    await expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled()
  },
}

/** Not saved (`471:17432`): the reason above the footer, and Try again. */
export const NotSaved: Story = {
  args: {
    children: (
      <Form
        summary="Will update Name"
        failure={{
          title: "Couldn't save. Nothing was changed.",
          reason: "The connection dropped. Try again.",
        }}
      />
    ),
  },
  play: async () => {
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "The connection dropped."
    )
    await expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeEnabled()
  },
}
