/**
 * Waits until every animation inside `el` has finished, so a story's end
 * state (and the accessibility check after it) is read at rest, not halfway
 * through a fade.
 */
export async function settled(el: Element): Promise<void> {
  await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished))
}
