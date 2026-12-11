import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { arbitraryNetwork } from "@/test/arbitrary-network"

import {
  DEFAULT_REQUIRED,
  groupStatus,
  missingRequired,
  sectionStatus,
  STATUSES,
  statusCounts,
  type StatusCounts,
} from "./status"

/*
 * A section's status, and the one word a group of them gets, on any mix of
 * sections: what Done, Sufficient and Not started promise a person.
 */

const counts = fc.record<StatusCounts>({
  "not-started": fc.nat(5),
  "in-progress": fc.nat(5),
  sufficient: fc.nat(5),
  done: fc.nat(5),
})

const total = (c: StatusCounts) => STATUSES.reduce((n, s) => n + c[s], 0)

describe("a section's status", () => {
  it("is done or sufficient exactly when nothing required is missing, done only in a pipeline", () => {
    fc.assert(
      fc.property(arbitraryNetwork(), (network) => {
        for (const section of network.sections) {
          const status = sectionStatus(section)
          const missing = missingRequired(section, DEFAULT_REQUIRED)
          expect(status === "done" || status === "sufficient").toBe(
            missing.length === 0
          )
          if (status === "done") expect(section.pipelineId).not.toBeNull()
          if (status === "sufficient") expect(section.pipelineId).toBeNull()
          expect(status === "not-started").toBe(
            missing.length === DEFAULT_REQUIRED.length
          )
        }
      })
    )
  })

  it("is counted once, under its own status", () => {
    fc.assert(
      fc.property(arbitraryNetwork(), (network) => {
        const c = statusCounts(network.sections)
        expect(total(c)).toBe(network.sections.length)
      })
    )
  })
})

describe("a group's one word", () => {
  it("is Done only when every section is done", () => {
    fc.assert(
      fc.property(counts, (c) => {
        expect(groupStatus(c) === "done").toBe(
          c.done > 0 && c.done === total(c)
        )
      })
    )
  })

  it("is Not started when no section has begun, an empty group included", () => {
    fc.assert(
      fc.property(counts, (c) => {
        expect(groupStatus(c) === "not-started").toBe(
          c["not-started"] === total(c)
        )
      })
    )
  })

  it("is Sufficient only when every section is sufficient", () => {
    fc.assert(
      fc.property(counts, (c) => {
        expect(groupStatus(c) === "sufficient").toBe(
          c.sufficient > 0 && c.sufficient === total(c)
        )
      })
    )
  })

  it("is In progress for every other mix, all in progress included", () => {
    fc.assert(
      fc.property(counts, (c) => {
        // Every section done, every one sufficient, or none begun (an empty
        // group too): each has its own word. All in progress is In progress.
        const pure = (["not-started", "done", "sufficient"] as const).some(
          (s) => c[s] === total(c)
        )
        expect(groupStatus(c) === "in-progress").toBe(!pure)
      })
    )
  })
})
