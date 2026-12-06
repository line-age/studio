import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import { WarningMark } from "./warning-mark"

const WHY = "Sources disagree: 10 in by 1931, 12 in by 1937."

function renderMark() {
  return render(
    <TooltipProvider delay={0}>
      <p>
        12 in <WarningMark why={WHY} />
      </p>
    </TooltipProvider>
  )
}

describe("WarningMark", () => {
  it("is heard as its one sentence, so nothing depends on pointing", () => {
    renderMark()
    expect(screen.getByRole("img", { name: WHY })).toBeInTheDocument()
  })

  it("says the same sentence when pointed at", async () => {
    const user = userEvent.setup()
    renderMark()
    await user.hover(screen.getByRole("img", { name: WHY }))
    // The sentence shows a second time: in the popup, beside the label.
    expect(await screen.findByText(WHY)).toBeVisible()
  })
})
