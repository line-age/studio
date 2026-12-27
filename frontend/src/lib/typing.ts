/** Whether a key pressed there types into a field, and is no shortcut. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof Element &&
  target.closest("input, textarea, select, [contenteditable]") !== null
