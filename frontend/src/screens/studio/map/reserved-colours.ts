import { colourDistance } from "@/lib/colour"

const RESERVED = [
  ["--primary", "the blue of a selected line"],
  ["--state-ai", "the purple of a proposal"],
  ["--state-cited", "the green of a cited fact"],
  ["--state-unknown", "the orange of Unknown"],
  ["--state-rejected", "the red of a rejected claim"],
  ["--state-note", "the yellow of a note"],
] as const

const TOO_CLOSE = 5

export function reservedWarning(
  hex: string,
  read: (token: string) => string = (token) =>
    getComputedStyle(document.documentElement).getPropertyValue(token)
): string | undefined {
  const close = RESERVED.flatMap(([token, words]) => {
    const code = read(token).trim()
    if (!/^#[0-9a-f]{6}$/i.test(code)) return []
    const distance = colourDistance(hex, code)
    return distance < TOO_CLOSE ? [{ words, distance }] : []
  }).sort((a, b) => a.distance - b.distance)
  return close[0]
    ? `Close to ${close[0].words}. You can still use it.`
    : undefined
}
