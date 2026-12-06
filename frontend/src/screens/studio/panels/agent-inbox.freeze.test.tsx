import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { parseNetwork, type Network } from "@/data/schema"
import { renderInStudio } from "@/test/in-studio"
import { evidenceNetwork } from "@/test/network"

import { AgentInbox } from "./agent-inbox"

/*
 * Temporary: freezes what the inbox shows and does before it is reshaped
 * (plan 2026-12-06-007, phase 1). Deleted once the new behaviour has its own
 * tests.
 */

function withCut(network: Network): Network {
  return parseNetwork({
    ...network,
    sections: network.sections.map((s) =>
      s.id === "s-6"
        ? {
            ...s,
            proposedEnds: [
              ...s.proposedEnds,
              { ...s.proposedEnds[0], id: "pe-2", kind: "cut" },
            ],
          }
        : s
    ),
  })
}

function withManyClaims(network: Network, n: number): Network {
  return parseNetwork({
    ...network,
    sections: network.sections.map((s) =>
      s.id === "s-2"
        ? {
            ...s,
            claims: s.claims!.map((c) =>
              c.attribute === "Diameter"
                ? {
                    ...c,
                    proposals: Array.from({ length: n }, (_, i) => ({
                      value: `${i + 1} in`,
                      citation: { source: `Invented review ${i + 1}` },
                    })),
                  }
                : c
            ),
          }
        : s
    ),
  })
}

async function openInbox(network: Network) {
  const user = userEvent.setup()
  await renderInStudio(<AgentInbox />, network)
  await user.click(screen.getByRole("button", { name: /proposals? waiting/ }))
  return { user, list: screen.getByRole("list", { name: "Proposals waiting" }) }
}

const items = (list: HTMLElement) => within(list).getAllByRole("listitem")

describe("the inbox (frozen)", () => {
  it("says how many proposals wait, folded until pressed", async () => {
    await renderInStudio(<AgentInbox />, evidenceNetwork())
    expect(
      screen.getByRole("button", { name: /3 proposals waiting/ })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("list", { name: "Proposals waiting" })
    ).not.toBeInTheDocument()
  })

  it("lists a proposed pipeline first, with Confirm all and Reject all", async () => {
    const { list } = await openInbox(evidenceNetwork())
    const first = items(list)[0]
    expect(first).toHaveTextContent("1 section could be one pipeline.")
    expect(first).toHaveTextContent("Proposed by the stitch tool")
    expect(first).toHaveTextContent("Best score 0.70.")
    expect(
      within(first).getByRole("button", { name: "Confirm all 1" })
    ).toBeInTheDocument()
    expect(
      within(first).getByRole("button", { name: "Reject all" })
    ).toBeInTheDocument()
  })

  it("shows a proposed end with Confirm and Reject", async () => {
    const { list } = await openInbox(evidenceNetwork())
    const end = items(list).find((li) =>
      li.textContent?.includes("a later map no longer shows it.")
    )!
    expect(end).toHaveTextContent("Ends")
    expect(
      within(end).getByRole("button", { name: "Confirm" })
    ).toBeInTheDocument()
    expect(
      within(end).getByRole("button", { name: "Reject" })
    ).toBeInTheDocument()
  })

  it("shows a candidate claim with Accept and Reject", async () => {
    const { list } = await openInbox(evidenceNetwork())
    const claim = items(list).find((li) =>
      li.textContent?.startsWith("Diameter of")
    )!
    expect(claim).toHaveTextContent("8 in")
    expect(
      within(claim).getByRole("button", { name: "Accept" })
    ).toBeInTheDocument()
  })

  it("shows a proposed cut with no button", async () => {
    const { list } = await openInbox(withCut(evidenceNetwork()))
    const cut = items(list).find((li) =>
      li.textContent?.includes("no longer shows part of it.")
    )!
    expect(cut).toHaveTextContent("A cut cannot be decided here yet.")
    expect(within(cut).queryByRole("button")).not.toBeInTheDocument()
  })

  it("takes a decided proposal off the list and the count", async () => {
    const { user, list } = await openInbox(evidenceNetwork())
    const end = items(list).find((li) =>
      li.textContent?.includes("a later map no longer shows it.")
    )!
    await user.click(within(end).getByRole("button", { name: "Reject" }))
    expect(
      await screen.findByRole("button", { name: /2 proposals waiting/ })
    ).toBeInTheDocument()
    expect(screen.queryByText(/a later map no longer shows it\./)).toBeNull()
  })

  it("shows twenty at a time, then how many more", async () => {
    const { user, list } = await openInbox(
      withManyClaims(evidenceNetwork(), 25)
    )
    expect(items(list)).toHaveLength(20)
    await user.click(screen.getByRole("button", { name: "Show 7 more" }))
    expect(items(list)).toHaveLength(27)
    expect(screen.queryByRole("button", { name: /more$/ })).toBeNull()
  })
})
