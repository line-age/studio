import catalogue from "./screen-commands.json"

/*
 * What the Agent's chat may set on this screen: the filters of the Filters
 * panel and the switch, by key (plan 2026-12-14-002, KTD2). The same file is
 * the Agent's (agent/contract/screen-commands.json); a test on each side holds
 * the two copies equal. A key the file lacks is never set.
 */

/** The key of each filter the chat may set, in the file's order. */
export const SCREEN_FILTERS: readonly string[] = catalogue.filters.map(
  (filter) => filter.key
)

/** Whether the chat may set this filter. */
export const isScreenFilter = (key: string | null | undefined): key is string =>
  key != null && SCREEN_FILTERS.includes(key)
