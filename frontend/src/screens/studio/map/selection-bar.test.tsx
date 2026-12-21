import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import { SelectionBar } from "./selection-bar"

const RULE =
  "in Calder County, first shown by the 1937 edition, owned by Harlow Gas Company"

describe("the selection bar", () => {
  it("says the chat's rule as the count's tooltip, and reads it out", async () => {
    render(
      <TooltipProvider delay={0}>
        <SelectionBar
          count={3}
          rule={RULE}
          onAsk={vi.fn()}
          onShowOnMap={vi.fn()}
          onClear={vi.fn()}
        />
      </TooltipProvider>
    )
    // Not on the bar, but read out with the count.
    expect(screen.getByRole("status")).toHaveTextContent(`3 selected ${RULE}`)
    expect(screen.getAllByText(RULE)).toHaveLength(1)
    const user = userEvent.setup()
    await user.tab()
    await user.tab()
    // Focused, the count shows the rule a second time: in its tooltip.
    expect(await screen.findAllByText(RULE)).toHaveLength(2)
  })
})
