import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import { HeadCell } from "./head-cell"

/** jsdom lays nothing out: say how wide the head's name is and has room for. */
function nameWidths(needs: number, has: number) {
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(needs)
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(has)
}

function renderHead() {
  render(
    <TooltipProvider delay={0}>
      <table>
        <thead>
          <tr>
            <HeadCell
              label="First seen"
              type="number"
              width={70}
              onSort={() => {}}
            />
          </tr>
        </thead>
      </table>
    </TooltipProvider>
  )
}

afterEach(() => vi.restoreAllMocks())

describe("a column's head", () => {
  it("shows its whole name on pointing when the cell cuts it short", async () => {
    nameWidths(61, 7)
    renderHead()
    const user = userEvent.setup()
    await user.hover(screen.getByRole("button", { name: "First seen" }))
    // The name shows a second time: in the popup, beside the head.
    expect(await screen.findAllByText("First seen")).toHaveLength(2)
  })

  it("shows no tooltip when the name fits", async () => {
    nameWidths(61, 61)
    renderHead()
    const user = userEvent.setup()
    await user.hover(screen.getByRole("button", { name: "First seen" }))
    expect(screen.getAllByText("First seen")).toHaveLength(1)
  })
})
