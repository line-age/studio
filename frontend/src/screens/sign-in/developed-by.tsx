import { TightLineLogo } from "./tight-line-logo"

/** Tight Line's own site, where the credit leads. */
export const TIGHT_LINE_URL = "https://tightlinesoftware.com/"

/**
 * The credit at the bottom left of the sign-in page (Figma `DevelopedBy`,
 * `31:783`): "Developed by", then Tight Line's logo, which links to Tight
 * Line's site in a new tab.
 */
export function DevelopedBy() {
  return (
    <p className="flex items-center gap-1.25 type-label whitespace-nowrap text-muted-foreground">
      Developed by
      <a
        href={TIGHT_LINE_URL}
        target="_blank"
        rel="noreferrer"
        className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <TightLineLogo className="h-3.5 w-auto text-primary" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </p>
  )
}
