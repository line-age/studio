export type SettingName =
  | "VITE_DATA_SOURCE"
  | "VITE_FIXTURE_URL"
  | "VITE_STORE_NETWORK"
  | "VITE_STORE_BBOX"
  | "VITE_MAPBOX_TOKEN"
  | "VITE_AUTH"

export function setting(name: SettingName): string {
  const value: unknown = import.meta.env[name]
  return typeof value === "string" ? value : ""
}
