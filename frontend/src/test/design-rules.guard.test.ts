import { expect, it } from "vitest"

/*
 * The design guide's rules a machine can check (docs/design-system.md, "How
 * things look"): colour only through tokens, shadows only the four shadow
 * tokens, and no italic (Unknown has one mark, never an italic placeholder).
 * A class that breaks one fails here, with its file and line.
 */

const sources = import.meta.glob(["../**/*.{ts,tsx}", "!**/*.test.{ts,tsx}"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>

const RULES = [
  {
    rule: "a raw palette colour (use a colour token)",
    pattern:
      /\b(?:bg|text|border|ring|fill|stroke|outline|decoration|from|via|to)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|black|white)\b/,
  },
  {
    rule: "a raw hex colour (use a colour token)",
    pattern: /\[#[0-9a-fA-F]{3,8}\]/,
  },
  {
    rule: "a stock shadow (use shadow-panel, -popover, -map-control or -focus-ring)",
    pattern: /\bshadow-(?:2xs|xs|sm|md|lg|xl|2xl)\b/,
  },
  { rule: "italic (Unknown has one mark)", pattern: /\bitalic\b/ },
]

/**
 * Lines allowed to break a rule, each with why. Keep this short: a new entry
 * needs a reason the guide accepts.
 */
const ALLOWED: Record<string, string> = {
  // shadcn's modal backdrop; the `overlay` token is the tour's, much darker.
  // Whether modals dim like the tour is the owner's call.
  "components/ui/dialog.tsx: bg-black": "owner decides",
  // The pressed pill of the scope switch; no shadow token fits a pill on a
  // track, and section 35 means to replace the switch.
  "screens/studio/panels/scope-switch.tsx: shadow-sm": "replaced by section 35",
}

function breaches() {
  const found: string[] = []
  for (const [path, source] of Object.entries(sources)) {
    const file = path.replace(/^\.\.\//, "")
    if (file.startsWith("test/") || file.startsWith("styles/")) continue
    source.split("\n").forEach((line, index) => {
      for (const { rule, pattern } of RULES) {
        const hit = line.match(pattern)
        if (!hit) continue
        if (ALLOWED[`${file}: ${hit[0]}`]) continue
        found.push(`${file}:${index + 1} ${rule}: ${hit[0]}`)
      }
    })
  }
  return found
}

it("keeps colour, shadow and type to the design guide's tokens", () => {
  expect(breaches()).toEqual([])
})
