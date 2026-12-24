const QUIET = "data-quiet-focus"

export function focusQuietly(element: HTMLElement | null) {
  if (!element) return
  element.setAttribute(QUIET, "")
  element.addEventListener("blur", () => element.removeAttribute(QUIET), {
    once: true,
  })
  element.focus()
}

export const isQuietlyFocused = (element: Element | undefined) =>
  element?.hasAttribute(QUIET) ?? false
