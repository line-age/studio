import { describe, expect, it } from "vitest"

import { shareWords } from "./share-words"

describe("a part's share as the donut says it", () => {
  it("rounds to a whole percent in between", () => {
    expect(shareWords(1, 3)).toBe("33%")
    expect(shareWords(1, 100)).toBe("1%")
  })

  it("never says 0% for a part that holds something", () => {
    expect(shareWords(6, 2318)).toBe("under 1%")
  })

  it("never says 100% for a part that is not all of it", () => {
    expect(shareWords(2312, 2318)).toBe("over 99%")
    expect(shareWords(995, 1000)).toBe("over 99%")
  })

  it("says 0% for nothing and 100% for everything", () => {
    expect(shareWords(0, 10)).toBe("0%")
    expect(shareWords(10, 10)).toBe("100%")
    expect(shareWords(0, 0)).toBe("0%")
  })
})
