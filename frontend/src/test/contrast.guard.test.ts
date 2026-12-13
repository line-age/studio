import { describe, expect, it } from "vitest"

import { readSource, sourceFiles } from "./source-files"

/*
 * The focus ring needs 3:1 against what it sits on (WCAG 2.4.11), and small
 * text 4.5:1 (WCAG 1.4.3). The tokens come from Figma, so a value changed
 * there and built here is checked here. Fields are filled (`--input` is the
 * fill), so their edge is not a control edge; the focus ring is. Dividers
 * (`border`) are not controls and are left light on purpose.
 */

const CONTROL_EDGES = ["--ring"]
const SURFACES = ["--background", "--sidebar", "--muted", "--card", "--popover"]

function tokens(css: string): Map<string, string> {
  const found = new Map<string, string>()
  for (const [, name, value] of css.matchAll(/(--[\w-]+):\s*(#[0-9a-f]+);/gi)) {
    if (!found.has(name)) found.set(name, value)
  }
  return found
}

function channels(hex: string): [number, number, number, number] {
  const h = hex.slice(1)
  const at = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255
  return [at(0), at(2), at(4), h.length === 8 ? at(6) : 1]
}

/** The colour as seen over an opaque surface. */
function over(fg: string, bg: string): [number, number, number] {
  const [r, g, b, a] = channels(fg)
  const [br, bgr, bb] = channels(bg)
  return [r * a + br * (1 - a), g * a + bgr * (1 - a), b * a + bb * (1 - a)]
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function contrast(fg: string, bg: string): number {
  const a = luminance(over(fg, bg))
  const b = luminance(over(bg, bg))
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

describe("the focus ring", () => {
  const values = tokens(readSource("styles/tokens.css"))

  for (const edge of CONTROL_EDGES) {
    for (const surface of SURFACES) {
      it(`${edge} is at least 3:1 on ${surface}`, () => {
        const fg = values.get(edge)
        const bg = values.get(surface)
        expect(fg, `${edge} in tokens.css`).toBeDefined()
        expect(bg, `${surface} in tokens.css`).toBeDefined()
        expect(contrast(fg!, bg!)).toBeGreaterThanOrEqual(3)
      })
    }
  }

  it("fails the old focus ring and input edge (planted)", () => {
    expect(contrast("#89c7d8a6", "#ffffff")).toBeLessThan(3)
    expect(contrast("#bccbd7", "#ffffff")).toBeLessThan(3)
  })
})

/* Where muted text is read: white, the band, a field's fill, the blue tint. */
const TEXT_SURFACES = ["--background", "--band", "--input", "--primary-subtle"]

describe("small text", () => {
  const values = tokens(readSource("styles/tokens.css"))
  const ratio = (fg: string, bg: string) => {
    expect(values.get(fg), `${fg} in tokens.css`).toBeDefined()
    expect(values.get(bg), `${bg} in tokens.css`).toBeDefined()
    return contrast(values.get(fg)!, values.get(bg)!)
  }

  for (const surface of TEXT_SURFACES) {
    it(`muted text is at least 4.5:1 on ${surface}`, () => {
      expect(ratio("--muted-foreground", surface)).toBeGreaterThanOrEqual(4.5)
    })
  }

  it("the word Unknown is at least 4.5:1 on white", () => {
    expect(
      ratio("--state-unknown-foreground", "--background")
    ).toBeGreaterThanOrEqual(4.5)
  })

  it("fails the lighter muted the issue suggested, on a field (planted)", () => {
    expect(contrast("#5f7388", "#edf2f6")).toBeLessThan(4.5)
  })

  /*
   * Unknown is 4.5:1 on white only, 4.19 on the band: it is never text on a
   * band. A line that sets both is caught here.
   */
  it("never sets the word Unknown on the band", () => {
    const UNKNOWN_TEXT = /\btext-state-unknown(?:-foreground)?\b/
    const BAND = /\bbg-(?:band|muted|statusbar)\b/
    const found = sourceFiles()
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
      .flatMap((file) =>
        readSource(file)
          .split("\n")
          .flatMap((line, i) =>
            UNKNOWN_TEXT.test(line) && BAND.test(line)
              ? [`${file}:${i + 1}`]
              : []
          )
      )
    expect(found).toEqual([])
  })
})
