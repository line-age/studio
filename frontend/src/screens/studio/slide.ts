let current: Promise<void> | null = null
const listeners = new Set<() => void>()

export function startSlide(ended: Promise<unknown>): Promise<boolean> {
  const mine: Promise<void> = ended.then(() => undefined)
  current = mine
  listeners.forEach((listener) => listener())
  return mine.then(() => {
    if (current !== mine) return false
    current = null
    return true
  })
}

export function onSlideStart(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function slideEnd(): Promise<void> | null {
  return current
}
