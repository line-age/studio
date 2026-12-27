import type { KeyboardEvent } from "react"

/**
 * The arrow keys of a pop-up with a search box over a list (the ARIA
 * combobox pattern's keys): Down goes from the box to the first choice and on,
 * Up goes back, Home and End jump within the list, and typing in the list goes
 * on in the box. Enter in the box picks when one choice is left; with more,
 * the person says which. Choices carry `data-pick`; put this on what holds
 * the box and the list.
 */
export function onPickKeys(event: KeyboardEvent<HTMLElement>) {
  if (event.nativeEvent.isComposing) return
  const root = event.currentTarget
  const box = root.querySelector<HTMLInputElement>("input[type=search]")
  const picks = [
    ...root.querySelectorAll<HTMLElement>("[data-pick]:not(:disabled)"),
  ]
  const inBox = event.target === box
  const at = picks.findIndex((pick) => pick === document.activeElement)
  const go = (to: HTMLElement | null | undefined) => {
    event.preventDefault()
    to?.focus()
  }
  if (event.key === "ArrowDown" && (inBox || at >= 0))
    return go(picks[Math.min(at + 1, picks.length - 1)])
  if (event.key === "ArrowUp" && at >= 0)
    return go(at === 0 ? box : picks[at - 1])
  if (event.key === "Home" && at >= 0) return go(picks[0])
  if (event.key === "End" && at >= 0) return go(picks.at(-1))
  if (event.key === "Enter" && inBox && picks.length === 1) {
    event.preventDefault()
    picks[0].click()
    return
  }
  const types =
    event.key.length === 1 &&
    event.key !== " " &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  // Not prevented: the letter lands in the box, which has the focus by then.
  // Stopped: the same letter is also a key of the map ("l" is Lasso).
  if (types && at >= 0) {
    event.stopPropagation()
    box?.focus()
  }
}
