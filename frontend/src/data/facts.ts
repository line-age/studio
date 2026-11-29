import type { Claim, ClaimEntry } from "./schema"

/*
 * A section's facts: every claim behind one row, and what the row and the
 * fact window say about them. Pure: no React, no store shapes.
 */

/**
 * Every claim behind a row, one entry each: accepted first, then proposed.
 * Store's detail keeps them apart; for data that folds them into one claim
 * (the sample), the claim is one accepted entry and each proposal one more.
 */
export function entriesOf(claim: Claim): ClaimEntry[] {
  if (claim.entries) return claim.entries
  // Wholly from the section's history: every citation names the same feature.
  const from = new Set(claim.citations.map((c) => c.inheritedFrom))
  const inherited =
    from.size === 1 ? claim.citations[0]?.inheritedFrom : undefined
  const accepted: ClaimEntry[] =
    claim.value === null
      ? []
      : [
          {
            ...(claim.id ? { id: claim.id } : {}),
            value: claim.value,
            state: "accepted",
            ...(claim.valid ? { valid: claim.valid } : {}),
            ...(claim.madeAt ? { madeAt: claim.madeAt } : {}),
            ...(inherited ? { inheritedFrom: inherited } : {}),
            replaced: [],
            citations: claim.citations,
          },
        ]
  return [
    ...accepted,
    ...claim.proposals.map((p): ClaimEntry => ({
      ...(p.id ? { id: p.id } : {}),
      value: p.value,
      state: "proposed",
      replaced: [],
      citations: [p.citation],
    })),
  ]
}
