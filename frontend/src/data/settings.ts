import { z } from "zod"

type SettingName =
  | "VITE_DATA_SOURCE"
  | "VITE_FIXTURE_URL"
  | "VITE_STORE_NETWORK"
  | "VITE_STORE_BBOX"
  | "VITE_MAPBOX_TOKEN"
  | "VITE_AUTH"

const atStart = z.object({
  mapboxToken: z.string().optional(),
  storeNetwork: z.string().optional(),
})

type AtStart = z.infer<typeof atStart>

const SET_AT_START: Partial<Record<SettingName, keyof AtStart>> = {
  VITE_MAPBOX_TOKEN: "mapboxToken",
  VITE_STORE_NETWORK: "storeNetwork",
}

let fromStart: AtStart = {}

export async function readStartSettings(
  read: typeof fetch = fetch
): Promise<void> {
  try {
    const response = await read("/config.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    })
    if (!response.ok) return
    const parsed = atStart.safeParse(await response.json())
    if (parsed.success) fromStart = parsed.data
  } catch {
    return
  }
}

export function forgetStartSettings(): void {
  fromStart = {}
}

export function setting(name: SettingName): string {
  const key = SET_AT_START[name]
  const started = key ? fromStart[key] : undefined
  if (started) return started
  const built: unknown = import.meta.env[name]
  return typeof built === "string" ? built : ""
}
