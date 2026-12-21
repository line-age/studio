import type { Decorator } from "@storybook/react-vite"

/**
 * A block drawn inside the widget's frame at one width of the chat: the
 * container its `@md/widget:` rules and its measured charts follow. Narrow
 * is the chat at its narrowest, 288; wide is the widget's cap, 560.
 */
export function atWidgetWidth(width: "narrow" | "wide"): Decorator {
  const Decorated: Decorator = (Story) => (
    <div
      data-testid="widget-frame"
      className={`@container/widget ${width === "wide" ? "w-140" : "w-72"}`}
    >
      <Story />
    </div>
  )
  return Decorated
}

/** The frame's inner width, and how wide one of its parts is drawn, in px. */
export function widthsIn(canvasElement: HTMLElement, part: Element) {
  const frame = canvasElement.querySelector('[data-testid="widget-frame"]')
  return {
    frame: frame?.getBoundingClientRect().width ?? 0,
    part: part.getBoundingClientRect().width,
  }
}
