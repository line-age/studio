export interface Hsv {
  h: number
  s: number
  v: number
}

const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n))

export function readHex(text: string): string | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim())
  if (!match) return null
  const code = match[1].toLowerCase()
  const full = code.length === 3 ? code.replace(/./g, (c) => c + c) : code
  return `#${full}`
}

function channels(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = channels(hex)
  const v = Math.max(r, g, b)
  const spread = v - Math.min(r, g, b)
  const sector =
    spread === 0
      ? 0
      : v === r
        ? ((g - b) / spread + 6) % 6
        : v === g
          ? (b - r) / spread + 2
          : (r - g) / spread + 4
  return { h: sector * 60, s: v === 0 ? 0 : spread / v, v }
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const part = (n: number) => {
    const k = (n + clamp(h, 0, 360) / 60) % 6
    const level = v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
    return Math.round(level * 255)
      .toString(16)
      .padStart(2, "0")
  }
  return `#${part(5)}${part(3)}${part(1)}`
}

function oklab(hex: string): [number, number, number] {
  const [r, g, b] = channels(hex).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  )
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

export function colourDistance(a: string, b: string): number {
  const [x, y] = [oklab(a), oklab(b)]
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}
