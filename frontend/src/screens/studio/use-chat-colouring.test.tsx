import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderInStudio } from "@/test/in-studio"

import { useColouring } from "./use-chat-colouring"

/*
 * The words along each line while the Colour by widget labels them: the
 * section's size as its row reads it, and nothing where the size is Unknown.
 * On the invented test network Alder to Birch (s-1) has a diameter cited and
 * Birch to Cedar (s-2) none.
 */

function Labels({ labels }: { labels: boolean }) {
  const colouring = useColouring({ kind: "by", fact: "owner", labels })
  const of = colouring?.labelOf
  return <p>{of ? `${of("s-1")}|${of("s-2")}` : "none"}</p>
}

describe("labelling each line with its size", () => {
  it("puts the size along a line that has one, and nothing along one that has none", async () => {
    await renderInStudio(<Labels labels />)
    expect(screen.getByText("12 in|")).toBeVisible()
  })

  it("labels nothing while the switch is off", async () => {
    await renderInStudio(<Labels labels={false} />)
    expect(screen.getByText("none")).toBeVisible()
  })
})
