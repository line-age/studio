/** One attribute a source speaks for, as the source card lists it. */
export type SourceRow = {
  /** "Owner". */
  attribute: string
  /** What the page says: "Harlow Gas Company". */
  value: string
  /** What store holds now; null is Unknown. */
  inStore: string | null
  /** cite's confidence, 0 to 1. */
  confidence: number
  /** Ticked rows are saved on Accept. */
  ticked: boolean
}

/** How a confidence reads: two decimals, never a percent (the owner, 2026-12-14). */
export function confidenceWords(confidence: number): string {
  return confidence.toFixed(2)
}

/**
 * What Accept will do with the ticked rows (Figma `132:647`): a value store
 * lacks or holds otherwise is saved, cited to this page; a value store holds
 * already gains this page as a source. The foot's line and the button's
 * count both come from here.
 */
export function acceptWords(rows: SourceRow[]): {
  line: string
  button: string
  count: number
} {
  const ticked = rows.filter((r) => r.ticked)
  const saves = ticked.filter((r) => r.inStore !== r.value).length
  const sources = ticked.length - saves
  const parts = [
    saves > 0 ? `Saves ${saves}, cited to this page` : null,
    sources > 0
      ? `Adds ${sources} ${sources === 1 ? "source" : "sources"}`
      : null,
  ].filter(Boolean)
  return {
    line: parts.length ? parts.join("; ") : "Nothing ticked",
    button: ticked.length > 1 ? `Accept ${ticked.length}` : "Accept",
    count: ticked.length,
  }
}
