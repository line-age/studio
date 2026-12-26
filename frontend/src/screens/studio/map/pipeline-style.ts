import { z } from "zod"
import { create } from "zustand"

import { useStudio } from "../studio-store"

/*
 * How a pipeline is drawn on the map, kept per person in this browser, per
 * network (the owner's default for the issue's decision 7): its colour and
 * whether its name runs along its line. Hidden is the store's
 * `hiddenPipelines`, the same state the left list's eye sets.
 */

/**
 * The colours offered for a pipeline (Figma ColourSwatches, `376:2504`; the
 * owner, 2026-12-26), each at least 3:1 on the map and easy to tell from the
 * next. They are not tokens, so they are written here, once. None is a state colour or the selection
 * blue: colour changes the hue only, dash and weight keep their meaning.
 */
export const PALETTE = [
  { name: "Aqua", color: "#0891a5" },
  { name: "Lime", color: "#5f9000" },
  { name: "Forest", color: "#0b4a26" },
  { name: "Navy", color: "#1a1f78" },
  { name: "Magenta", color: "#d922a8" },
  { name: "Plum", color: "#74105a" },
  { name: "Cocoa", color: "#6f4a22" },
] as const

const STYLE = z.object({
  color: z.string().optional(),
  label: z.boolean().optional(),
})
type PipelineStyle = z.infer<typeof STYLE>

/** By network, then by pipeline. */
const HELD = z.record(z.string(), z.record(z.string(), STYLE))
type Held = z.infer<typeof HELD>

const KEY = "studio.map-style"

function read(): Held {
  try {
    const parsed = HELD.safeParse(JSON.parse(localStorage.getItem(KEY) ?? "{}"))
    return parsed.success ? parsed.data : {}
  } catch {
    return {}
  }
}

function write(held: Held) {
  try {
    localStorage.setItem(KEY, JSON.stringify(held))
  } catch {
    // A browser that keeps nothing still colours the map for this visit.
  }
}

interface StyleState {
  held: Held
  set: (network: string, pipelineId: string, change: PipelineStyle) => void
  /** Reads the browser again: a test, or another tab. */
  reread: () => void
}

const NO_STYLES: Readonly<Record<string, PipelineStyle>> = {}

export const useMapStyle = create<StyleState>((set) => ({
  held: read(),
  set: (network, pipelineId, change) =>
    set((s) => {
      const mine = { ...(s.held[network] ?? {}) }
      const next = { ...(mine[pipelineId] ?? {}), ...change }
      if (next.color === undefined) delete next.color
      if (!next.label) delete next.label
      if (Object.keys(next).length === 0) delete mine[pipelineId]
      else mine[pipelineId] = next
      const held = { ...s.held, [network]: mine }
      write(held)
      return { held }
    }),
  reread: () => set({ held: read() }),
}))

/** The pipelines' styles of the network on screen, by pipeline id. */
export function usePipelineStyles(): Readonly<Record<string, PipelineStyle>> {
  const network = useStudio((s) => s.networkKey)
  return useMapStyle((s) => s.held[network] ?? NO_STYLES)
}

/**
 * What the right panel's Style rows show for one pipeline and do:
 * its colour, its label and whether its lines are drawn.
 */
export function usePipelineOnTheMap(pipelineId: string) {
  const network = useStudio((s) => s.networkKey)
  const style = usePipelineStyles()[pipelineId] ?? {}
  const set = useMapStyle((s) => s.set)
  const hidden = useStudio((s) => s.hiddenPipelines.has(pipelineId))
  const toggleHidden = useStudio((s) => s.toggleHidden)
  return {
    color: style.color ?? null,
    onColorChange: (color: string | null) =>
      set(network, pipelineId, { color: color ?? undefined }),
    label: style.label === true,
    onLabelChange: (label: boolean) => set(network, pipelineId, { label }),
    shown: !hidden,
    onShownChange: (shown: boolean) => {
      if (shown === hidden) toggleHidden(pipelineId)
    },
  }
}
