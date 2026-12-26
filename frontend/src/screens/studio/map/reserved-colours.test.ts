import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

import { PALETTE } from "./pipeline-style"
import { reservedWarning } from "./reserved-colours"

const css = readFileSync("src/styles/tokens.css", "utf8")
const token = (name: string) =>
  new RegExp(`${name}: (#[0-9a-f]{6});`).exec(css)?.[1] ?? ""

it("says which meaning a colour is close to", () => {
  expect(reservedWarning("#2f6be0", token)).toBe(
    "Close to the blue of a selected line. You can still use it."
  )
  expect(reservedWarning("#7c3aed", token)).toMatch(/purple of a proposal/)
})

it("says nothing of a colour that means nothing, nor of those offered", () => {
  expect(reservedWarning("#2f7d6b", token)).toBeUndefined()
  for (const { color } of PALETTE)
    expect(reservedWarning(color, token)).toBeUndefined()
})
