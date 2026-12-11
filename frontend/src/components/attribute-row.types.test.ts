import type { ComponentProps } from "react"
import { expectTypeOf, it } from "vitest"

import type { AttributeRow } from "./attribute-row"

/*
 * A row reacts to the pointer only when it opens something (plan 008, 2.5):
 * a press is given as onOpen, which also brings the hover, never as a bare
 * onClick that would leave a row lighting up for nothing, or a working row
 * that does not light up.
 */
type Props = ComponentProps<typeof AttributeRow>

it("takes onOpen, not onClick", () => {
  expectTypeOf<Props>().toHaveProperty("onOpen")
  expectTypeOf<Props>().not.toHaveProperty("onClick")
})
