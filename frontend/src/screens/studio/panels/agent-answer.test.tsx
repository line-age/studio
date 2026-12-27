import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { AgentAnswerRef, AgentStatement } from "@/data/agent/answer"

import { AgentSources } from "./agent-sources"
import { AgentStatementView, NOT_LOADED, type Things } from "./agent-statement"
import { AgentSteps } from "./agent-steps"

/*
 * An answer's parts, each its own look: the kind as a grey prefix, sections and
 * pipelines as white pills in the sentence, a number after what a source backs,
 * the sources listed below, the reads folded above. Invented data.
 */

const SECTION = "11111111-1111-4111-8111-111111111111"
const NEIGHBOUR = "44444444-4444-4444-8444-444444444444"
const LOADED: Record<string, string> = {
  [SECTION]: "section 11111111",
  [NEIGHBOUR]: "section 44444444",
}
// What Studio has loaded, by name; anything else is outside the area it opened.
const name = (id: string) => LOADED[id] ?? null

const owner: AgentAnswerRef = {
  type: "claim",
  id: "c-1",
  feature_id: NEIGHBOUR,
  attribute: "owner",
  status: "accepted",
  label: "section 44444444",
  source: "Example Gazette, vol. 32 no. 3, p. 52",
}

const lead: AgentStatement = {
  kind: "lead",
  text: "section 44444444, drawn touching section 11111111, has the owner Invented Gas Co., in 1932. Worth checking whether that holds for section 11111111.",
  refs: [{ type: "feature", id: SECTION, label: "section 11111111" }, owner],
}

function answered(
  statements: AgentStatement[],
  open: (ref: AgentAnswerRef) => void = vi.fn(),
  things?: Things
) {
  return render(
    <AgentSources statements={statements} name={name} open={open}>
      {statements.map((statement, i) => (
        <AgentStatementView
          key={i}
          statement={statement}
          name={name}
          open={open}
          things={things}
        />
      ))}
    </AgentSources>
  )
}

const cited = (id: string, source: string): AgentAnswerRef => ({
  ...owner,
  id,
  source,
})

const withLines = (
  refs: AgentAnswerRef[],
  lines: AgentStatement["lines"]
): AgentStatement => ({
  kind: "answer",
  text: (lines ?? [])
    .map((l) => (l.item ? "- " : "") + l.pieces.map((p) => p.text).join(""))
    .join("\n"),
  refs,
  lines,
})

const words = (text: string, ...sources: number[]) => ({
  text,
  kind: "words" as const,
  sources,
})
const value = (text: string, ...sources: number[]) => ({
  text,
  kind: "value" as const,
  sources,
})

describe("a statement", () => {
  it("says its kind as a prefix, and its sections are pills that open them", async () => {
    const open = vi.fn()
    render(<AgentStatementView statement={lead} name={name} open={open} />)
    expect(screen.getByText(/Lead, not a fact ·/)).toBeInTheDocument()
    const links = screen.getAllByRole("button", { name: "section 11111111" })
    expect(links).toHaveLength(2)
    await userEvent.click(links[0])
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: SECTION }))
    await userEvent.click(
      screen.getByRole("button", { name: "section 44444444" })
    )
    expect(open).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: NEIGHBOUR })
    )
  })

  it("leaves a section Studio has not loaded as plain text, saying why", () => {
    const open = vi.fn()
    const onlySection = (id: string) => (id === SECTION ? LOADED[id] : null)
    render(
      <AgentStatementView statement={lead} name={onlySection} open={open} />
    )
    expect(
      screen.queryByRole("button", { name: "section 44444444" })
    ).toBeNull()
    expect(screen.getAllByText("section 44444444")[0]).toHaveAttribute(
      "title",
      NOT_LOADED
    )
  })

  it("has no number when no source is recorded, and a plain claim no prefix", () => {
    answered([
      {
        kind: "fact",
        text: "The owner is Invented Gas Co., in 1932.",
        refs: [{ ...owner, source: null }],
      },
    ])
    expect(screen.queryByRole("button", { name: /^Source/ })).toBeNull()
    expect(screen.queryByRole("region", { name: "Sources" })).toBeNull()
    expect(screen.queryByText(/not in store ·|Inferred ·/)).toBeNull()
  })

  it("lights what a pill names while it is pointed at, a pipeline as one", async () => {
    const things = {
      isPipeline: (id: string) => id === SECTION,
      point: vi.fn(),
    }
    answered([lead], vi.fn(), things)
    const [pill] = screen.getAllByRole("button", { name: "section 11111111" })
    await userEvent.hover(pill)
    expect(things.point).toHaveBeenLastCalledWith(SECTION)
    await userEvent.unhover(pill)
    expect(things.point).toHaveBeenLastCalledWith(null)
  })
})

describe("what a line rests on", () => {
  const GAZETTE = "Example Gazette, vol. 32 no. 3, p. 41"
  const MAP = "1931 edition"
  const refs = [cited("c-1", GAZETTE), cited("c-2", MAP), cited("c-3", GAZETTE)]
  const listed = withLines(refs, [
    { item: false, pieces: [words("What is recorded:")] },
    {
      item: true,
      pieces: [words("Owner: "), value("Alder Gas Co."), words(", 1931", 0)],
    },
    { item: true, pieces: [words("First shown: "), value("1931 map", 1)] },
    { item: true, pieces: [words("Diameter: "), value("20 in", 2)] },
  ])

  it("stands as a number after it, the same source with the same number", () => {
    answered([listed])
    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent)
    ).toEqual([
      "Owner: Alder Gas Co., 19311",
      "First shown: 1931 map2",
      "Diameter: 20 in1",
      `1 ${GAZETTE}`,
      `2 ${MAP}`,
    ])
  })

  it("opens the claim that number backs there, and the list opens the first", async () => {
    const open = vi.fn()
    answered([listed], open)
    const numbers = screen.getAllByRole("button", {
      name: `Source 1, ${GAZETTE}`,
    })
    await userEvent.click(numbers[1])
    expect(open).toHaveBeenLastCalledWith(refs[2])
    await userEvent.click(screen.getByRole("button", { name: `1 ${GAZETTE}` }))
    expect(open).toHaveBeenLastCalledWith(refs[0])
  })

  it("keeps counting across the statements of one answer", () => {
    answered([
      listed,
      withLines(
        [cited("c-4", "County record, p. 3")],
        [{ item: false, pieces: [words("It has an operator.", 0)] }]
      ),
    ])
    expect(
      screen.getByRole("button", { name: "Source 3, County record, p. 3" })
    ).toBeInTheDocument()
  })

  it("lists only the sources a number stands for", () => {
    answered([
      withLines(refs, [
        { item: false, pieces: [words("Its owner is not clear.")] },
      ]),
    ])
    expect(screen.queryByRole("region", { name: "Sources" })).toBeNull()
  })

  it("has its number at the end in an answer from before", async () => {
    const open = vi.fn()
    answered([{ ...lead, kind: "fact" }], open)
    await userEvent.click(
      screen.getByRole("button", {
        name: "Source 1, Example Gazette, vol. 32 no. 3, p. 52",
      })
    )
    expect(open).toHaveBeenCalledWith(owner)
  })
})

describe("a text with line breaks", () => {
  it("shows its paragraphs, and lines starting with a dash as a list", () => {
    const help: AgentStatement = {
      kind: "help",
      text: "I can tell you:\n- What is known\n- What is not\n\nNot yet: comparing.",
      refs: [],
    }
    render(<AgentStatementView statement={help} name={name} open={vi.fn()} />)
    expect(screen.getByText("I can tell you:")).toBeInTheDocument()
    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent)
    ).toEqual(["What is known", "What is not"])
    expect(screen.getByText("Not yet: comparing.")).toBeInTheDocument()
  })

  it("lists the person's earlier questions, the same words twice if asked twice", () => {
    const asked: AgentStatement = {
      kind: "asked_before",
      text: "Earlier in this chat you asked, oldest first:\n- “Who owns it?”\n- “Who owns it?”",
      refs: [],
    }
    render(<AgentStatementView statement={asked} name={name} open={vi.fn()} />)
    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent)
    ).toEqual(["“Who owns it?”", "“Who owns it?”"])
  })
})

describe("the steps above an answer", () => {
  const steps = [
    { text: "Read section 11111111", done: true },
    { text: "Read what surrounds section 11111111", done: true },
    { text: "Writing the answer", done: true },
    { text: "Checking the answer", done: true },
  ]

  it("are folded once done, counting the reads, and open on a click", async () => {
    render(<AgentSteps steps={steps} working={false} />)
    const trigger = screen.getByRole("button", {
      name: /Read 2 things/,
    })
    expect(trigger).toHaveAttribute("aria-expanded", "false")
    expect(screen.queryByText("Writing the answer")).toBeNull()
    await userEvent.click(trigger)
    // Opened: one row a step, as StepDetails draws them.
    expect(screen.getAllByRole("definition")).toHaveLength(4)
    expect(screen.getAllByText(/the answer/)).toHaveLength(2)
  })

  it("are open while it works, with the step under way", () => {
    render(
      <AgentSteps
        steps={[steps[0], { text: "Writing the answer", done: false }]}
        working
      />
    )
    // One working line, with the step under way.
    expect(screen.getByRole("status")).toHaveTextContent("Writing the answer")
  })

  it("counts a step that reads many as many", async () => {
    render(
      <AgentSteps
        steps={[{ text: "Read 10 sections and 2 pipelines", done: true }]}
        working={false}
      />
    )
    expect(
      screen.getByRole("button", { name: /Read 12 things/ })
    ).toBeInTheDocument()
  })
})

describe("the sources below an answer", () => {
  const answerWith = (n: number) => {
    const refs = Array.from({ length: n }, (_, i) =>
      cited(`c-${i}`, `Example journal ${i + 1}, p. ${i + 1}`)
    )
    return withLines(
      refs,
      refs.map((_, i) => ({ item: true, pieces: [words(`Fact ${i}`, i)] }))
    )
  }
  const inList = () =>
    within(screen.getByRole("region", { name: "Sources" })).getAllByRole(
      "listitem"
    )

  it("are all listed up to four", () => {
    answered([answerWith(4)])
    expect(inList()).toHaveLength(4)
    expect(screen.queryByRole("button", { name: /more sources/ })).toBeNull()
  })

  it("are three from five on, and the rest open in place", async () => {
    answered([answerWith(5)])
    expect(inList()).toHaveLength(3)
    await userEvent.click(
      screen.getByRole("button", { name: "2 more sources" })
    )
    expect(inList()).toHaveLength(5)
    expect(screen.queryByRole("button", { name: /more sources/ })).toBeNull()
  })
})

describe("counting what was read", () => {
  it("says when nothing was read, and counts each kind", () => {
    const { unmount } = render(
      <AgentSteps
        steps={[{ text: "Checking the answer", done: true }]}
        working={false}
      />
    )
    expect(
      screen.getByRole("button", { name: /Wrote and checked the answer/ })
    ).toBeInTheDocument()
    unmount()
    render(
      <AgentSteps
        steps={[{ text: "Read 3 sections and 1 pipeline", done: true }]}
        working={false}
      />
    )
    expect(
      screen.getByRole("button", { name: /Read 4 things/ })
    ).toBeInTheDocument()
  })
})

describe("an inferred statement", () => {
  it("says what Inferred means when the word is hovered or focused", async () => {
    const inferred: AgentStatement = {
      kind: "worked_out",
      text: "section 11111111 is first shown on the 1932 map.",
      refs: [{ type: "feature", id: SECTION, label: "section 11111111" }],
    }
    render(
      <AgentStatementView statement={inferred} name={name} open={vi.fn()} />
    )
    await userEvent.tab()
    expect(await screen.findByText(/No source states this/)).toBeInTheDocument()
  })
})

describe("an inferred statement over several lines", () => {
  it("keeps its prefix", () => {
    const inferred: AgentStatement = {
      kind: "worked_out",
      text: "section 11111111 is first shown on the 1932 map.\nIt is about 76 km long as drawn.",
      refs: [{ type: "feature", id: SECTION, label: "section 11111111" }],
    }
    render(
      <AgentStatementView statement={inferred} name={name} open={vi.fn()} />
    )
    expect(screen.getByText(/Inferred/)).toBeInTheDocument()
  })

  it("keeps it above a statement that is only a list", () => {
    const leads: AgentStatement = {
      kind: "lead",
      text: "- Look in the 1931 journal.\n- Look in the county records.",
      refs: [],
    }
    render(<AgentStatementView statement={leads} name={name} open={vi.fn()} />)
    expect(screen.getByText(/Lead, not a fact/)).toBeInTheDocument()
    expect(screen.getAllByRole("listitem")).toHaveLength(2)
  })
})

describe("a source's number", () => {
  it("shows the passage and a link to the page on hover, and marks its line", async () => {
    const quoted: AgentStatement = {
      ...lead,
      refs: [
        {
          ...owner,
          quote: "Invented Gas Co. owns the line to Sampleton.",
          url: "https://example.org/gazette/32/3#page=52",
          role: "states",
        },
      ],
    }
    answered([{ ...quoted, kind: "fact" }])
    await userEvent.hover(screen.getByRole("button", { name: /^Source 1/ }))
    expect(
      await screen.findByText(/Invented Gas Co\. owns the line to Sampleton\./)
    ).toBeInTheDocument()
    expect(screen.getByText("States it")).toBeInTheDocument()
    expect(screen.getByText("Cited")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Open the page/ })).toHaveAttribute(
      "href",
      "https://example.org/gazette/32/3#page=52"
    )
    for (const button of [/^Source 1/, /^1 /])
      expect(
        screen
          .getByRole("button", { name: button })
          .querySelector("[data-pointed]")
      ).not.toBeNull()
  })
})

describe("what a source does for a value", () => {
  it.each([
    ["map_shows", "1931", "Shown on this map, as of 1931"],
    ["map_shows", null, "Shown on this map"],
    ["map_omits", "1946-05", "Not on this map, as of 1946"],
    ["map_omits", null, "Not on this map"],
    ["confirms", null, "Confirms it"],
  ])("%s, %s: %s", async (role, as_of, said) => {
    answered([
      { kind: "fact", text: "It is there.", refs: [{ ...owner, role, as_of }] },
    ])
    await userEvent.hover(screen.getByRole("button", { name: /^Source 1/ }))
    expect(await screen.findByText(said)).toBeInTheDocument()
  })
})

describe("an edit the Agent prepared", () => {
  it("shows no Fill in the edit on any other kind of statement", () => {
    render(<AgentStatementView statement={lead} name={name} open={vi.fn()} />)
    expect(
      screen.queryByRole("button", { name: "Fill in the edit" })
    ).not.toBeInTheDocument()
  })
})

describe("an answer the Agent wrote, in its house shape", () => {
  const overview: AgentStatement = {
    kind: "answer",
    text: "It is a section in Oklahoma.\n\nKnown: its diameter is 12 in.\nNot known: its name, owner and operator.\nOn the map: section 11111111 is first shown on the 1932 map.",
    refs: [{ type: "feature", id: SECTION, label: "section 11111111" }],
  }

  it("sets each label apart on its own line, and keeps a named section a link", async () => {
    const open = vi.fn()
    render(<AgentStatementView statement={overview} name={name} open={open} />)
    for (const label of ["Known", "Not known", "On the map"])
      expect(screen.getByText(label)).toBeInTheDocument()
    expect(
      screen.getByText(/its name, owner and operator\./)
    ).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "section 11111111" })
    )
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: SECTION }))
  })
})

describe("a value entered by hand", () => {
  it("is never shown as a citation", async () => {
    const byHand: AgentStatement = {
      kind: "answer",
      text: "Its diameter is 31 in.",
      refs: [{ ...owner, attribute: "diameter", source: "Studio edit" }],
    }
    const open = vi.fn()
    answered([byHand], open)
    await userEvent.click(
      screen.getByRole("button", {
        name: "Diameter of section 44444444, entered by hand",
      })
    )
    expect(open).toHaveBeenCalledWith(byHand.refs[0])
    expect(screen.queryByRole("button", { name: /^Source/ })).toBeNull()
    expect(screen.queryByText("Studio edit")).not.toBeInTheDocument()
    expect(screen.queryByText("Cited")).not.toBeInTheDocument()
  })
})
