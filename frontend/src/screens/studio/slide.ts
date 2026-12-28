let current: Promise<void> | null = null

export function startSlide(ended: Promise<unknown>): Promise<boolean> {
  const mine: Promise<void> = ended.then(() => undefined)
  current = mine
  return mine.then(() => {
    if (current !== mine) return false
    current = null
    return true
  })
}

export function slideEnd(): Promise<void> | null {
  return current
}
