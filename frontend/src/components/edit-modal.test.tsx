import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import {
  EditModal,
  EditModalBody,
  EditModalFooter,
  EditModalHeader,
} from "./edit-modal"
import { Input } from "./ui/input"

/** An edit window that starts saving when its action is pressed. */
function SavesOnPress({ onSubmit }: { onSubmit: () => void }) {
  const [saving, setSaving] = useState(false)
  return (
    <EditModal
      open
      onOpenChange={() => {}}
      onSubmit={() => {
        onSubmit()
        setSaving(true)
      }}
    >
      <EditModalHeader title="Pipeline P-0012" />
      <EditModalBody>
        <Input aria-label="Name" />
      </EditModalBody>
      <EditModalFooter
        summary="Will update Name"
        action="Save changes"
        ready
        saving={saving}
      />
    </EditModal>
  )
}

describe("an edit window while it saves", () => {
  it("keeps the focus on its action, which reads Saving and is unavailable", async () => {
    render(<SavesOnPress onSubmit={vi.fn()} />)
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))
    const action = screen.getByRole("button", { name: "Saving" })
    expect(action).toHaveAttribute("aria-disabled", "true")
    expect(action).toHaveFocus()
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled()
  })

  it("saves once, whatever is pressed while it saves", async () => {
    const onSubmit = vi.fn()
    render(<SavesOnPress onSubmit={onSubmit} />)
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))
    await userEvent.click(screen.getByRole("button", { name: "Saving" }))
    await userEvent.type(screen.getByLabelText("Name"), "x{Enter}")
    expect(onSubmit).toHaveBeenCalledOnce()
  })
})
