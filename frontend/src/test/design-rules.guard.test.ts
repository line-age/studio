import { expect, it } from "vitest"

import { readSource, sourceFiles } from "./source-files"

/*
 * The design guide's rules a machine can check (docs/design-system.md, "How
 * things look"): colour only through tokens, shadows only the shadow
 * tokens, and no italic (Unknown has one mark, never an italic placeholder);
 * in our own parts, weight only through a type-ui-* style and radius only on
 * the scale ("Type"; "Space, size, radius, depth"); a duration only on the
 * motion scale, 100, 150 or 200 ms, and never on every property at once
 * ("Motion"); icons only from our own set ("Icons"); one focus ring. shadcn's components/ui
 * keeps its own weights and radii: controls follow base-nova.
 * A class that breaks one fails here, with its file and line.
 */

const sources = sourceFiles().filter(
  (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)
)

const RULES: { rule: string; pattern: RegExp; oursOnly?: true }[] = [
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
    rule: "a stock shadow (use shadow-panel, -popover, -map-control, -float or -focus-ring)",
    pattern: /\bshadow-(?:2xs|xs|sm|md|lg|xl|2xl)\b/,
  },
  { rule: "italic (Unknown has one mark)", pattern: /\bitalic\b/ },
  {
    rule: "a weight class (use a type-ui-* style, as type-ui-sm-medium)",
    pattern:
      /\bfont-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)\b/,
    oursOnly: true,
  },
  {
    rule: "a radius off the scale (rounded-sm, -md, -lg, -xl, -2xl or -full)",
    pattern:
      /\brounded(?:-(?:t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee))?-(?:xs|3xl|4xl|\[[^\]]*\])/,
    oursOnly: true,
  },
  {
    rule: "a duration off the motion scale (duration-100, -150 or -200)",
    pattern: /\bduration-(?!(?:100|150|200)\b)(?:\d+|\[[^\]]*\])/,
  },
  {
    rule: "transition-all (name what changes: transition-colors, -transform, -opacity)",
    pattern: /\btransition-all\b/,
  },
  {
    rule: "an icon that is not ours (use components/icons/icon.tsx)",
    pattern: /from "lucide-react"/,
  },
  {
    rule: "a focus ring off the one width (focus-visible:ring-2)",
    pattern: /\bfocus-visible:ring-[13-9]\b/,
  },
  {
    rule: "a see-through focus ring (ring-ring: at half strength it is 2:1, not 3:1)",
    pattern: /\bring-ring\/\d+/,
  },
]

/**
 * Lines allowed to break a rule, each with why. Keep this short: a new entry
 * needs a reason the guide accepts.
 */
const ALLOWED: Record<string, string> = {
  // shadcn's modal backdrop; the `overlay` token is the tour's, much darker.
  // Whether modals dim like the tour is the owner's call.
  "components/ui/dialog.tsx: bg-black": "owner decides",
  // The sign-in load bar's leading edge: a 3 px bar, rounded to its height.
  "screens/sign-in/sign-in-screen.tsx: rounded-r-xs": "load bar edge",
  // A pipeline row's line key: a 2 px stroke, rounded to its height.
  "components/pipeline-row.tsx: rounded-xs": "line key stroke",
  // shadcn's date-picker pattern: an outline Button set back to normal weight so
  // it reads as a field (a type-ui-* style would also change the button's size).
  "components/year-picker.tsx: font-normal": "shadcn date-picker trigger",
  // The LoadBar fills while sign-in waits and fades out once it is done: a
  // progress bar, the guide's one exception to the motion scale ("Motion").
  "components/load-bar.tsx: duration-700": "LoadBar fill",
  "components/load-bar.tsx: duration-300": "LoadBar fade out",
}

function breaches() {
  const found: string[] = []
  for (const file of sources) {
    if (file.startsWith("test/") || file.startsWith("styles/")) continue
    readSource(file)
      .split("\n")
      .forEach((line, index) => {
        for (const { rule, pattern, oursOnly } of RULES) {
          if (oursOnly && file.startsWith("components/ui/")) continue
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
