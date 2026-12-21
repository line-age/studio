import { describe, expect, it } from "vitest"

import { localDay } from "./to-network"

describe("a day store gives, read in the reader's own time zone", () => {
  it("is the local day of a time, not its UTC date", () => {
    const at = "2026-12-18T23:49:00Z"
    const when = new Date(at)
    const two = (n: number) => String(n).padStart(2, "0")
    expect(localDay(at)).toBe(
      `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}`
    )
  })

  it("leaves a bare day, or what is not a time, as it is", () => {
    expect(localDay("2026-12-18")).toBe("2026-12-18")
    expect(localDay("sometime late")).toBe("sometime l")
  })
})
