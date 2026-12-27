import { describe, expect, it } from "vitest"

import {
  afterEdit,
  asSent,
  closedUp,
  mentionAt,
  segmentsOf,
  tagToDelete,
  withTag,
  type Tag,
} from "./tagged-text"

const TEXT = "Is @Harlow trunk older than @Orrin to Tolland?"
const tagged = (name: string): Tag<string> => {
  const start = TEXT.indexOf(`@${name}`)
  return { start, end: start + name.length + 1, item: name }
}
const TRUNK = tagged("Harlow trunk")
const ORRIN = tagged("Orrin to Tolland")
const TAGS = [TRUNK, ORRIN]

const named = (text: string, tags: readonly Tag<string>[]) =>
  tags.map((tag) => text.slice(tag.start, tag.end))

describe("what is being looked for with @", () => {
  it.each([
    ["@", 1, { start: 0, query: "" }],
    ["Is @har", 7, { start: 3, query: "har" }],
    ["Is #harlow tr", 13, { start: 3, query: "harlow tr" }],
    ["Is @har", 5, { start: 3, query: "h" }],
    ["me@home", 7, null],
    ["no mark", 7, null],
    ["@a\nb", 4, null],
  ])("%j at %i", (text, caret, found) => {
    expect(mentionAt(text, caret, [])).toEqual(found)
  })

  it("is nothing inside or after a tag already picked", () => {
    expect(mentionAt(TEXT, TRUNK.end, TAGS)).toBeNull()
    expect(mentionAt(TEXT, TRUNK.end + 4, TAGS)).toBeNull()
  })
})

describe("an edit", () => {
  it.each([
    ["before both", "Now, is @Harlow trunk older than @Orrin to Tolland?"],
    ["between them", "Is @Harlow trunk much older than @Orrin to Tolland?"],
    ["after both", `${TEXT} And why?`],
    ["right after one", "Is @Harlow trunk's older than @Orrin to Tolland?"],
  ])("%s keeps them where their names are", (_, after) => {
    expect(named(after, afterEdit(TEXT, after, TAGS))).toEqual([
      "@Harlow trunk",
      "@Orrin to Tolland",
    ])
  })

  it("inside one lets it go, and keeps the other", () => {
    const after = TEXT.replace("Harlow", "Harlw")
    expect(named(after, afterEdit(TEXT, after, TAGS))).toEqual([
      "@Orrin to Tolland",
    ])
  })

  it("that clears the box lets all go", () => {
    expect(afterEdit(TEXT, "", TAGS)).toEqual([])
  })
})

describe("a pick", () => {
  it("writes the name where the letters were, and a space after it", () => {
    const { text, tags, caret } = withTag("Is @har", [], {
      from: 3,
      to: 7,
      name: "Harlow trunk",
      item: "p",
    })
    expect(text).toBe("Is @Harlow trunk ")
    expect(tags).toEqual([{ start: 3, end: 16, item: "p" }])
    expect(caret).toBe(17)
  })

  it("adds no space before a full stop, and moves the tags after it", () => {
    const start = "Is @ or @Orrin to Tolland?"
    const orrin = { start: 8, end: 25, item: "s" }
    const { text, tags } = withTag(start, [orrin], {
      from: 3,
      to: 4,
      name: "Alder",
      item: "a",
    })
    expect(text).toBe("Is @Alder or @Orrin to Tolland?")
    expect(named(text, tags as Tag<string>[])).toEqual([
      "@Alder",
      "@Orrin to Tolland",
    ])
    expect(
      withTag("Is it @?", [], { from: 6, to: 7, name: "A", item: 1 }).text
    ).toBe("Is it @A?")
  })
})

describe("a mark that closes a sentence", () => {
  const tag = { start: 3, end: 9, item: 1 }
  it.each([
    ["right after a pick, takes its space", "Is @Alder ?", "Is @Alder?"],
    ["a letter does not", "Is @Alder o", "Is @Alder o"],
  ])("%s", (_, after, closed) => {
    expect(closedUp("Is @Alder ", after, after.length, [tag])).toBe(closed)
  })

  it("leaves a space the person put elsewhere", () => {
    expect(closedUp("Is it ", "Is it ?", 7, [tag])).toBe("Is it ?")
  })
})

describe("taking a tag off by key", () => {
  it("is the one before the cursor for Backspace, after it for Delete", () => {
    expect(tagToDelete(TAGS, TRUNK.end, "Backspace")).toBe(TRUNK)
    expect(tagToDelete(TAGS, TRUNK.end + 1, "Backspace")).toBeUndefined()
    expect(tagToDelete(TAGS, TRUNK.start, "Delete")).toBe(TRUNK)
    expect(tagToDelete(TAGS, TRUNK.start, "Backspace")).toBeUndefined()
    expect(tagToDelete(TAGS, TRUNK.end, "Delete")).toBeUndefined()
  })
})

describe("a message as it is sent", () => {
  it("has the names without their mark, each still in its place", () => {
    const { words, tags } = asSent(`  ${TEXT} `, [
      { ...TRUNK, start: TRUNK.start + 2, end: TRUNK.end + 2 },
      { ...ORRIN, start: ORRIN.start + 2, end: ORRIN.end + 2 },
    ])
    expect(words).toBe("Is Harlow trunk older than Orrin to Tolland?")
    expect(named(words, tags)).toEqual(["Harlow trunk", "Orrin to Tolland"])
  })
})

describe("a text cut at its tags", () => {
  it("gives back every word", () => {
    const cut = segmentsOf(TEXT, TAGS)
    expect(cut.map((s) => s.text).join("")).toBe(TEXT)
    expect(cut.filter((s) => s.tag)).toHaveLength(2)
  })

  it("leaves out a tag that does not fit the text", () => {
    expect(segmentsOf("short", [{ start: 2, end: 90, item: 1 }])).toEqual([
      { text: "short" },
    ])
  })
})
