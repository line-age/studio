import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { parseNetwork, type Network } from "@/data/schema"
import { renderInStudio } from "@/test/in-studio"
import { evidenceNetwork } from "@/test/network"

import { useStudio } from "../studio-store"
import { AgentInbox } from "./agent-inbox"

/*
 * The inbox draws each proposal as the chat's card, and a cut as a line to
 * look at (Figma section 36, board C). Invented test network: a proposed
 * pipeline, a proposed end and a candidate claim.
 */

function withCut(network: Network): Network {
  return parseNetwork({
    ...network,
    sections: network.sections.map((s) =>
      s.id === "s-6"
        ? {
            ...s,
            proposedEnds: [{ ...s.proposedEnds[0], id: "pe-2", kind: "cut" }],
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

/** S-0005, already in a pipeline, proposed into the same one as S-0004. */
function withPlaced(network: Network): Network {
  return parseNetwork({
    ...network,
    sections: network.sections.map((s) =>
      s.id === "s-5"
        ? {
            ...s,
            proposedMemberships: [
              { id: "pm-2", pipelineId: "p-3", score: 0.6, proposer: "stitch" },
            ],
          }
        : s
    ),
  })
}

/** The end on S-0006 with no editions to rest on and no tool named. */
function withBareEnd(network: Network): Network {
  return parseNetwork({
    ...network,
    sections: network.sections.map((s) =>
      s.id === "s-6"
        ? {
            ...s,
            proposedEnds: [
              { ...s.proposedEnds[0], citations: [], proposer: undefined },
            ],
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

const card = (name: RegExp) => screen.getByRole("article", { name })

describe("the inbox", () => {
  it("says how many proposals wait, folded until pressed", async () => {
    await renderInStudio(<AgentInbox />, evidenceNetwork())
    expect(
      screen.getByRole("button", { name: /3 proposals waiting/ })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("list", { name: "Proposals waiting" })
    ).not.toBeInTheDocument()
  })

  it("draws a proposed pipeline as a card: which tool, how sure, Confirm all and Reject all", async () => {
    await openInbox(evidenceNetwork())
    const pipeline = card(/^Make one pipeline of 1 section$/)
    expect(pipeline).toHaveTextContent(
      "Proposed by the stitch tool, how sure 0.70. You decide."
    )
    expect(pipeline).toHaveTextContent("Not in a pipeline →")
    expect(
      within(pipeline).getByRole("button", { name: "Confirm all 1" })
    ).toBeInTheDocument()
    expect(
      within(pipeline).getByRole("button", { name: "Reject all" })
    ).toBeInTheDocument()
  })

  it("draws a proposed end as a card with the editions it rests on", async () => {
    await openInbox(evidenceNetwork())
    const end = card(/^Last seen of .*: 1931$/)
    expect(end).toHaveTextContent("1931, not on 1937")
    expect(end).toHaveTextContent("how sure 0.99")
    expect(
      within(end).getByRole("button", { name: "Confirm" })
    ).toBeInTheDocument()
    expect(
      within(end).getByRole("button", { name: "Reject" })
    ).toBeInTheDocument()
  })

  it("decides a candidate claim with Confirm, never Accept", async () => {
    await openInbox(evidenceNetwork())
    const claim = card(/^Diameter of .*: 8 in$/)
    expect(claim).toHaveTextContent("Proposed. You decide.")
    expect(
      within(claim).getByRole("button", { name: "Confirm" })
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull()
  })

  it("shows a proposed cut as a line to look at, decided in Same section", async () => {
    useStudio.setState({ selection: new Set() })
    const { user, list } = await openInbox(withCut(evidenceNetwork()))
    expect(screen.queryByRole("article", { name: /Cut|Last seen/ })).toBeNull()
    const cut = within(list)
      .getAllByRole("listitem")
      .find((li) => li.textContent?.startsWith("Cut "))!
    expect(cut).toHaveTextContent("proposed by the stitch tool, how sure 0.99.")
    expect(cut).toHaveTextContent("It is decided in Same section, not here.")
    expect(within(cut).getAllByRole("button")).toHaveLength(1)
    await user.click(within(cut).getByRole("button", { name: "Show on map" }))
    expect([...useStudio.getState().selection]).toEqual(["s-6"])
  })

  it("takes a decided proposal off the list and the count", async () => {
    const { user } = await openInbox(evidenceNetwork())
    const end = card(/^Last seen of/)
    await user.click(within(end).getByRole("button", { name: "Reject" }))
    expect(
      await screen.findByRole("button", { name: /2 proposals waiting/ })
    ).toBeInTheDocument()
    expect(screen.queryByRole("article", { name: /^Last seen of/ })).toBeNull()
  })

  it("confirms only the sections in no pipeline, and says the others stay where they are", async () => {
    await openInbox(withPlaced(evidenceNetwork()))
    const pipeline = card(/^Make one pipeline of 2 sections$/)
    expect(pipeline).toHaveTextContent(
      "1 section is already in another pipeline and stays there."
    )
    expect(
      within(pipeline).getByRole("button", { name: "Confirm 1" })
    ).toBeInTheDocument()
    expect(
      within(pipeline).queryByRole("button", { name: /Confirm all/ })
    ).toBeNull()
  })

  it("words an end with no editions to rest on without years", async () => {
    await openInbox(withBareEnd(evidenceNetwork()))
    const end = card(/^Fir to Gale ends$/)
    expect(end).toHaveTextContent("Proposed, how sure 0.99. You decide.")
    expect(end).toHaveTextContent(
      "A line traced as gone runs along this whole section."
    )
  })

  it("shows twenty at a time, then a line saying how many more wait", async () => {
    const { user, list } = await openInbox(
      withManyClaims(evidenceNetwork(), 25)
    )
    expect(within(list).getAllByRole("listitem")).toHaveLength(20)
    expect(screen.getByText("7 more proposals waiting.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Show 7 more" }))
    expect(within(list).getAllByRole("listitem")).toHaveLength(27)
    expect(screen.queryByText(/more proposals? waiting\./)).toBeNull()
  })
})
