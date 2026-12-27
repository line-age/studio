import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { agentAnswer } from "@/data/agent/answer"
import { renderInStudio } from "@/test/in-studio"

import { AgentCards, type AgentCardsValue } from "./agent-cards"
import { PipelineOfSection, ProposeOutcomes } from "./agent-finding"
import { AgentStatementView, ProposeFinding } from "./agent-statement"

/*
 * What cite found, as one waiting row (redesign Figma WaitingRow and
 * QuotedWords), from the
 * service's own invented example: the value as the title, the page's words,
 * the source, how sure it is and why, where it goes, why it is in doubt,
 * Propose and Decline. A lead is shown and never proposed.
 */

const EXAMPLES = import.meta.glob(
  "../../../../../agent/contract/examples/answer-finding.json",
  { eager: true, import: "default" }
)
const answer = agentAnswer.parse(Object.values(EXAMPLES)[0])
const findings = answer.statements.filter((s) => s.kind === "finding")
const name = () => null
const first = findings[0]
const asOwner = {
  ...first,
  finding: { ...first.finding!, attribute: "owner" as const },
}

const cards = (more: Partial<AgentCardsValue> = {}): AgentCardsValue => ({
  outcome: () => undefined,
  search: () => undefined,
  report: vi.fn(async () => undefined),
  start: vi.fn(),
  stop: vi.fn(),
  ask: vi.fn(),
  draft: vi.fn(),
  ...more,
})

function card() {
  return screen.getByRole("article", { name: /^Finding F1/ })
}

describe("a finding", () => {
  it("shows the value, the page's words and its source, and says it is not saved", async () => {
    await renderInStudio(
      <AgentStatementView statement={first} name={name} open={vi.fn()} />
    )
    const it = within(card())
    expect(it.getByRole("button", { name: "Propose" })).toBeVisible()
    expect(it.getByText(`“${first.finding!.quote}”`)).toBeVisible()
    expect(it.getByRole("link", { name: /Open page/ })).toHaveAttribute(
      "href",
      first.finding!.url
    )
  })

  it.each([
    ["41", /Vol 1, p\. 41 · Our journals/],
    [null, /Vol 1 · Our journals/],
  ])("names the printed page when it is known: %s", async (page, words) => {
    const title = "Example Gas Journal 1931-03-12: Vol 1"
    const date = "1931-03-12"
    const found = {
      ...first.finding!,
      source: "Our journals",
      title,
      date,
      page,
    }
    await renderInStudio(
      <AgentStatementView
        statement={{ ...first, finding: found }}
        name={name}
        open={vi.fn()}
      />
    )
    expect(within(card()).getByText(words)).toBeVisible()
  })

  it("sends an owner to the section's pipeline, or this section only", async () => {
    const propose = vi.fn()
    await renderInStudio(
      <AgentCards value={cards()}>
        <ProposeFinding value={propose}>
          <PipelineOfSection
            value={() => ({ id: "line-1", name: "North line" })}
          >
            <AgentStatementView
              statement={asOwner}
              name={name}
              open={vi.fn()}
            />
          </PipelineOfSection>
        </ProposeFinding>
      </AgentCards>
    )
    const user = userEvent.setup()
    expect(within(card()).getByText("Goes to")).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Propose" }))
    expect(propose).toHaveBeenLastCalledWith("F1", "line-1")
    await user.click(screen.getByRole("button", { name: "This section only" }))
    expect(within(card()).queryByText("Goes to")).toBeNull()
    await user.click(screen.getByRole("button", { name: "Propose" }))
    expect(propose).toHaveBeenLastCalledWith("F1", undefined)
  })

  it("says why it is in doubt", async () => {
    await renderInStudio(
      <AgentStatementView statement={findings[1]} name={name} open={vi.fn()} />
    )
    const reasons = findings[1].finding!.flags.map((f) => f.reason).join(" ")
    // A lead: its line opens to the words and why.
    await userEvent.click(
      screen.getByRole("button", { name: /^Lead, not saved/ })
    )
    expect(screen.getByText("In doubt")).toBeVisible()
    expect(screen.getByText(reasons)).toBeVisible()
  })

  it("proposes only when pressed, and only while the Agent may be asked", async () => {
    const propose = vi.fn()
    const view = await renderInStudio(
      <AgentCards value={cards()}>
        <ProposeFinding value={propose}>
          <AgentStatementView statement={first} name={name} open={vi.fn()} />
        </ProposeFinding>
      </AgentCards>
    )
    expect(propose).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: "Propose" }))
    expect(propose).toHaveBeenCalledWith("F1", undefined)
    view.unmount()
    await renderInStudio(
      <AgentCards value={cards()}>
        <ProposeFinding value={null}>
          <AgentStatementView statement={first} name={name} open={vi.fn()} />
        </ProposeFinding>
      </AgentCards>
    )
    expect(screen.getByRole("button", { name: "Propose" })).toBeDisabled()
  })

  it("once proposed, says so and points to the inbox", async () => {
    await renderInStudio(
      <ProposeOutcomes
        value={
          new Map([["F1", { state: "proposed" as const, text: "Proposed." }]])
        }
      >
        <AgentStatementView statement={first} name={name} open={vi.fn()} />
      </ProposeOutcomes>
    )
    expect(screen.getByText("Proposed")).toBeVisible()
    expect(screen.queryByRole("article")).toBeNull()
    expect(screen.getByRole("link", { name: /Open page/ })).toBeVisible()
    expect(screen.queryByRole("button", { name: "Propose" })).toBeNull()
  })

  it("is dismissed in the thread, and then writes nothing", async () => {
    const report = vi.fn(async () => undefined)
    await renderInStudio(
      <AgentCards value={cards({ report })}>
        <ProposeFinding value={vi.fn()}>
          <AgentStatementView statement={first} name={name} open={vi.fn()} />
        </ProposeFinding>
      </AgentCards>
    )
    await userEvent.click(screen.getByRole("button", { name: "Decline" }))
    expect(report).toHaveBeenCalledWith("F1", "dismissed")
  })

  it("reads Declined for everyone once the thread holds it", async () => {
    await renderInStudio(
      <AgentCards value={cards({ outcome: () => ({ state: "dismissed" }) })}>
        <ProposeFinding value={vi.fn()}>
          <AgentStatementView statement={first} name={name} open={vi.fn()} />
        </ProposeFinding>
      </AgentCards>
    )
    expect(
      screen.getByText(/^Declined · .*Nothing was written\.$/)
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Propose" })).toBeNull()
  })
})

describe("a finding store already holds", () => {
  it("says it is already proposed and offers no Propose", async () => {
    const held = {
      ...first,
      finding: {
        ...first.finding!,
        in_store: "candidate" as const,
        proposable: false,
        not_proposable: "store already holds it (a candidate)",
      },
    }
    await renderInStudio(
      <ProposeFinding value={vi.fn()}>
        <AgentStatementView statement={held} name={name} open={vi.fn()} />
      </ProposeFinding>
    )
    expect(screen.getByText(/^Already proposed · /)).toBeVisible()
    expect(screen.queryByRole("button", { name: "Propose" })).toBeNull()
  })
})

describe("how sure a finding is", () => {
  it("shows the confidence, how many checks passed and which did not", async () => {
    await renderInStudio(
      <AgentStatementView statement={first} name={name} open={vi.fn()} />
    )
    const it = within(card())
    expect(it.getByText(/how sure 0\.85, 4 of 5 checks$/)).toBeVisible()
    expect(
      it.getByText(/^The quote is on the page, word for word\./)
    ).toBeVisible()
    expect(it.getByText("A second source says the same.")).toBeVisible()
  })

  it("names the document and the source it is held by, and shows no page image", async () => {
    await renderInStudio(
      <AgentStatementView statement={first} name={name} open={vi.fn()} />
    )
    const it = within(card())
    expect(
      it.getByText(
        `${first.finding!.title}, p. 41 · ${first.finding!.source} · how sure 0.85, 4 of 5 checks`
      )
    ).toBeVisible()
    expect(it.queryByRole("img")).toBeNull()
    expect(it.queryByRole("button", { name: "Show the page" })).toBeNull()
  })

  it("adds the document's date when its title does not carry it", async () => {
    const undatedTitle = {
      ...first,
      finding: { ...first.finding!, title: "Invented Gas Review" },
    }
    await renderInStudio(
      <AgentStatementView statement={undatedTitle} name={name} open={vi.fn()} />
    )
    expect(
      within(card()).getByText(
        new RegExp(
          `^Invented Gas Review, ${first.finding!.date}, p. 41 · ${first.finding!.source} · `
        )
      )
    ).toBeVisible()
  })
})

describe("a lead", () => {
  const lead = findings[1]

  it("says it is a lead and why, keeps its link, and offers no Propose", async () => {
    await renderInStudio(
      <AgentCards value={cards()}>
        <ProposeFinding value={vi.fn()}>
          <AgentStatementView statement={lead} name={name} open={vi.fn()} />
        </ProposeFinding>
      </AgentCards>
    )
    const it = screen
    expect(
      it.getByText(
        (text) =>
          text.startsWith("Lead, not saved · ") &&
          // Its own sentence, so it starts with a capital.
          text.endsWith(lead.finding!.not_proposable!.slice(1))
      )
    ).toBeVisible()
    expect(it.getByRole("link", { name: /Open page/ })).toHaveAttribute(
      "href",
      lead.finding!.url
    )
    expect(it.queryByRole("button", { name: "Propose" })).toBeNull()
    expect(it.getByRole("button", { name: "Decline" })).toBeVisible()
  })
})
