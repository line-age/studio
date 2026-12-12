import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Suspense, type ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { testNetwork } from "@/test/network"

import { LeftPanelContext } from "../left-panel-context"
import { StudioDataProvider } from "../studio-data"
import { useCamera, useStudio } from "../studio-store"
import { StudioMap } from "./studio-map"

/*
 * The map's controls in the order Tab reaches them. jsdom draws no WebGL, so
 * Mapbox is a plain box here: only the controls laid over it are real.
 */

vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}))
vi.mock("react-map-gl/mapbox", () => ({
  default: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  AttributionControl: () => null,
  Layer: () => null,
  Source: ({ children }: { children?: ReactNode }) => <>{children}</>,
}))

async function renderMap() {
  const network = Promise.resolve(testNetwork())
  await act(async () => {
    render(
      <Suspense fallback="Loading">
        <TooltipProvider>
          <LeftPanelContext
            value={{
              panel: "pipelines",
              open: true,
              openPanel: () => {},
              togglePanel: () => {},
              toggleOpen: () => {},
              shown: true,
              rightShown: true,
              keep: () => {},
            }}
          >
            <StudioDataProvider network={network}>
              <StudioMap token="pk.test" />
            </StudioDataProvider>
          </LeftPanelContext>
        </TooltipProvider>
      </Suspense>
    )
  })
}

beforeEach(() => {
  // jsdom has no ResizeObserver; the map only refits on it.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  localStorage.clear()
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("Tab on the map", () => {
  it("reaches the controls at the top right before the tools at the bottom", async () => {
    const user = userEvent.setup()
    await renderMap()
    const reached: Element[] = []
    for (let i = 0; i < 30; i++) {
      await user.tab()
      if (reached.includes(document.activeElement!)) break
      reached.push(document.activeElement!)
    }
    const at = (name: RegExp) =>
      reached.indexOf(screen.getByRole("button", { name }))
    expect(at(/^Search the list$/)).toBeGreaterThanOrEqual(0)
    expect(at(/^Reset north$/)).toBeGreaterThan(at(/^Search the list$/))
    expect(at(/^Select/)).toBeGreaterThan(at(/^Reset north$/))
  })
})
