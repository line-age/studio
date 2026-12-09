import type { Decorator } from "@storybook/react-vite"
import { Suspense, useState } from "react"

import { StudioDataProvider } from "@/screens/studio/studio-data"

import { testNetwork } from "./network"

/** How the store answers a save in a story of an editing modal. */
export type StoreAnswer = "slow" | "lost"

/**
 * Holds an editing modal's story in Studio's data, on the invented test
 * network (Figma section 20). A save is made in memory, as on the sample;
 * a story with `parameters.store` saves to a store that answers as it says
 * instead (`answering` sets that answer), so Saving and a failed save can be
 * looked at.
 */
export const onTestNetwork: Decorator = function OnTestNetwork(
  Story,
  { parameters }
) {
  const [loaded] = useState(() => Promise.resolve(testNetwork()))
  const store = parameters.store as StoreAnswer | undefined
  return (
    <Suspense fallback={null}>
      <StudioDataProvider
        network={loaded}
        source={store ? "store" : "fixture"}
        reload={async () => true}
      >
        <Story />
      </StudioDataProvider>
    </Suspense>
  )
}

/**
 * A story's `beforeEach`: store answers every request as `answer` says, slow
 * (no answer yet) or lost (the connection dropped, a 502). Put back after.
 */
export function answering(answer: StoreAnswer) {
  return () => {
    const real = window.fetch
    window.fetch = () =>
      answer === "slow"
        ? new Promise<Response>(() => {})
        : Promise.resolve(new Response("", { status: 502 }))
    return () => {
      window.fetch = real
    }
  }
}

/** A section or a pipeline of the test network, by id. */
export const testSection = (id: string) =>
  testNetwork().sections.find((s) => s.id === id)!
export const testPipeline = (id: string) =>
  testNetwork().pipelines.find((p) => p.id === id)!
