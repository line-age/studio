import { beforeEach, describe, expect, it } from "vitest"

import { COLOUR_KEY, readColour, useStudio } from "./studio-store"

/*
 * How the chat coloured the map is the person's own, kept in this browser
 * for the network it was made in, across a reload (plan 2026-12-14-003, C11b).
 */

beforeEach(() => {
  localStorage.clear()
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("the chat's colouring, across a reload", () => {
  it("keeps a colouring by a fact for the network it was made in", () => {
    useStudio.setState({ chatColour: { kind: "by", fact: "owner" } })
    expect(readColour(useStudio.getState().networkKey)).toEqual({
      kind: "by",
      fact: "owner",
    })
    expect(readColour("electric")).toBeNull()
  })

  it("keeps a set's sections, its colour and its fade", () => {
    useStudio.setState({
      chatColour: {
        kind: "set",
        sectionIds: new Set(["s-1", "s-2"]),
        label: "Calder Valley",
        colour: "red",
        fade: true,
      },
    })
    const kept = readColour(useStudio.getState().networkKey)
    expect(kept).toMatchObject({ kind: "set", colour: "red", fade: true })
    expect(kept?.kind === "set" && [...kept.sectionIds]).toEqual(["s-1", "s-2"])
  })

  it("forgets it once the map is plain again", () => {
    useStudio.setState({ chatColour: { kind: "by", fact: "owner" } })
    useStudio.setState({ chatColour: null })
    expect(readColour(useStudio.getState().networkKey)).toBeNull()
  })

  it("brings each network's own back on a switch", () => {
    const key = useStudio.getState().networkKey
    useStudio.setState({ chatColour: { kind: "by", fact: "owner" } })
    useStudio.getState().resetForNetwork("electric")
    expect(useStudio.getState().chatColour).toBeNull()
    useStudio.getState().resetForNetwork(key)
    expect(useStudio.getState().chatColour).toEqual({
      kind: "by",
      fact: "owner",
    })
  })

  it("reads nothing from what it cannot read", () => {
    localStorage.setItem(COLOUR_KEY, "not json")
    expect(readColour("gas")).toBeNull()
    localStorage.setItem(COLOUR_KEY, JSON.stringify({ gas: { kind: "odd" } }))
    expect(readColour("gas")).toBeNull()
  })

  it("loses only a network's own when its entry cannot be read", () => {
    localStorage.setItem(
      COLOUR_KEY,
      JSON.stringify({
        electric: { kind: "odd" },
        gas: { kind: "by", fact: "owner" },
      })
    )
    expect(readColour("electric")).toBeNull()
    expect(readColour("gas")).toEqual({ kind: "by", fact: "owner" })
  })
})
