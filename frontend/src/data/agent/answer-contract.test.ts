import { describe, expect, it } from "vitest"
import { z } from "zod"

import { agentAnswer } from "./answer"

/*
 * Every list of values the Agent's answer may carry (its contract,
 * agent/contract/answer.schema.json) against the values Studio's own schema
 * (answer.ts) reads, found by walking both from the root: no list kept by
 * hand. An enum added on one side and not the other fails here.
 */

const SCHEMAS = import.meta.glob(
  "../../../../agent/contract/answer.schema.json",
  { eager: true, import: "default" }
)

type Node = Record<string, unknown>

const contract = Object.values(SCHEMAS)[0] as Node
const studio = z.toJSONSchema(agentAnswer, {
  io: "output",
  unrepresentable: "any",
}) as Node

/** A node, its $ref followed; anyOf, oneOf and allOf opened; null left out. */
function open(root: Node, node: unknown): Node[] {
  if (!node || typeof node !== "object") return []
  const n = node as Node
  if (typeof n.$ref === "string") {
    const path = n.$ref.replace(/^#\//, "").split("/")
    const target = path.reduce<unknown>(
      (at, key) => (at as Node | undefined)?.[key],
      root
    )
    return open(root, target)
  }
  const parts = [n.anyOf, n.oneOf, n.allOf].flatMap((p) =>
    Array.isArray(p) ? p : []
  )
  if (parts.length > 0) return parts.flatMap((p) => open(root, p))
  return n.type === "null" ? [] : [n]
}

/** The values a node lists, as enum or const; undefined when it lists none. */
function valuesOf(nodes: Node[]): string[] | undefined {
  const values = nodes.flatMap((n) => [
    ...(Array.isArray(n.enum) ? n.enum : []),
    ...("const" in n ? [n.const] : []),
  ])
  return values.length > 0 ? values.map(String).sort() : undefined
}

/** A property's one constant value, when it has one (a union member's `kind`). */
function constOf(root: Node, node: Node, key: string): string | undefined {
  const prop = (node.properties as Record<string, unknown> | undefined)?.[key]
  const values = valuesOf(open(root, prop))
  return values?.length === 1 ? values[0] : undefined
}

/**
 * Studio's members of the union a contract member is in: those with the same
 * constant in the same property (a block's `kind`), or all of them when the
 * member has no such constant.
 */
function sameMember(cNode: Node, sNodes: Node[]): Node[] {
  const props = Object.keys((cNode.properties ?? {}) as Node)
  for (const key of props) {
    const tag = constOf(contract, cNode, key)
    if (tag === undefined) continue
    const twins = sNodes.filter((n) => constOf(studio, n, key) === tag)
    if (twins.length > 0) return twins
  }
  return sNodes
}

interface Found {
  path: string
  sent: string[]
  read?: string[]
}

function walk(c: unknown, s: unknown, path: string, out: Found[]) {
  const cNodes = open(contract, c)
  const sNodes = open(studio, s)
  const sent = valuesOf(cNodes)
  if (sent) {
    out.push({ path, sent, read: valuesOf(sNodes) })
    return
  }
  for (const cNode of cNodes) {
    const props = (cNode.properties ?? {}) as Record<string, unknown>
    const twins = sameMember(cNode, sNodes)
    for (const [key, cProp] of Object.entries(props)) {
      const sProp = twins
        .map(
          (n) => (n.properties as Record<string, unknown> | undefined)?.[key]
        )
        .find((p) => p !== undefined)
      // A field Studio does not read cannot disagree with it.
      if (sProp !== undefined) walk(cProp, sProp, `${path}.${key}`, out)
    }
    if (cNode.items) {
      const sItems = twins.map((n) => n.items).find((i) => i !== undefined)
      if (sItems !== undefined) walk(cNode.items, sItems, `${path}[]`, out)
    }
  }
}

const found: Found[] = []
walk(contract, studio, "answer", found)

describe("Studio's answer schema, against the Agent's contract", () => {
  it("reaches the lists of values it reads", () => {
    expect(found.filter((f) => f.read).length).toBeGreaterThan(10)
  })

  it("reads each list of values with the same values the Agent sends", () => {
    const differ = found
      .filter((f) => f.read)
      .filter((f) => f.read!.join() !== f.sent.join())
      .map((f) => ({ path: f.path, sent: f.sent, read: f.read }))
    expect(differ).toEqual([])
  })

  it("reads as plain text only the fields listed here, each with why", () => {
    const plain = found.filter((f) => !f.read).map((f) => f.path)
    expect(plain.sort()).toEqual([
      // A key for the row only: never shown, nothing branches on it, so a
      // new attribute cannot make Studio refuse the answer.
      "answer.statements[].search.ruled_out[].attribute",
    ])
  })
})
