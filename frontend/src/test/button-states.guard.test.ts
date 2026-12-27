import { describe, expect, it } from "vitest"

import { buttonVariants } from "@/components/ui/button"
import { toggleVariants } from "@/components/ui/toggle"

import { readSource } from "./source-files"

/*
 * A button answers the pointer and the press: at rest, pointed at and pressed
 * are three fills a person can tell apart (docs/design-system.md, "Motion").
 * Two tokens can hold one colour, as `hover` and `accent` do, so the values
 * are compared, not the names.
 */

const css = readSource("styles/tokens.css")
const valueOf = (token: string) =>
  new RegExp(`--${token}:\\s*(#[0-9a-f]+);`, "i").exec(css)?.[1]

/** The colour a class list fills with under a prefix ("", "hover:"). */
function fill(classes: string, prefix: string): string | undefined {
  const token = classes
    .split(/\s+/)
    .filter((name) => name.startsWith(`${prefix}bg-`))
    .map((name) => name.slice(prefix.length + 3))
    .find((name) => name !== "clip-padding" && name !== "transparent")
  return token && (valueOf(token) ?? token)
}

const KINDS = {
  "Button default": buttonVariants({ variant: "default" }),
  "Button outline": buttonVariants({ variant: "outline" }),
  "Button secondary": buttonVariants({ variant: "secondary" }),
  "Button ghost": buttonVariants({ variant: "ghost" }),
  "Button tile": buttonVariants({ variant: "tile" }),
  "Button destructive": buttonVariants({ variant: "destructive" }),
  Toggle: toggleVariants(),
}

describe("a button's rest, hover and pressed fills", () => {
  for (const [kind, classes] of Object.entries(KINDS)) {
    it(`${kind}: three colours, none the same`, () => {
      const fills = ["", "hover:", "active:"].map((p) => fill(classes, p))
      expect(fills[1]).toBeDefined()
      expect(fills[2]).toBeDefined()
      expect(new Set(fills).size).toBe(3)
    })
  }

  it("fails a press that looks like the hover (planted)", () => {
    const old = "hover:bg-hover active:bg-accent"
    expect(fill(old, "hover:")).toBe(fill(old, "active:"))
  })
})
