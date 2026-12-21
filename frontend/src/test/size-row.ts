import type { FilterRow } from "@/data/derive"

export const sizeRow = (...sizes: string[]): FilterRow => ({
  fact: "diameter",
  comparison: "any-of",
  values: sizes,
  low: null,
  high: null,
  inAnyGroup: false,
  from: "person",
})
