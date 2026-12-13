/** Tight Line's own site, where the credit leads. */
export const TIGHT_LINE_URL = "https://tightlinesoftware.com/"

/**
 * The credit at the bottom left of the sign-in page (Figma `DevelopedBy`,
 * `31:783`): "Developed by", then the name in stronger type, which links to
 * Tight Line's site in a new tab.
 */
export function DevelopedBy() {
  return (
    <p className="flex items-center gap-1.25 type-label whitespace-nowrap text-muted-foreground">
      Developed by
      <a
        href={TIGHT_LINE_URL}
        target="_blank"
        rel="noreferrer"
        className="rounded-sm type-body-strong text-strong-foreground outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
      >
        Tight Line
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </p>
  )
}
