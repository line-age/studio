export const NUMBER_WIDTH = 32
export const ZOOM_WIDTH = 34

export const leadWidth = (zoom = false): number =>
  NUMBER_WIDTH + (zoom ? ZOOM_WIDTH : 0)

export const spanOf = (columns: number, zoom = false): number =>
  columns + 2 + (zoom ? 1 : 0)
