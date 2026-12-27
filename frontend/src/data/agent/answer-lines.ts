import { isByHand } from "./answer-sources"
import type { AgentStatement, AnswerLine, AnswerPiece } from "./answer"

const ITEM = "- "

type NameOf = (id: string) => string | null

function namesIn(
  statement: AgentStatement,
  nameOf: NameOf
): Map<string, number> {
  const names = new Map<string, number>()
  statement.refs.forEach((ref, at) => {
    if (ref.type !== "feature") return
    for (const name of [ref.label, nameOf(ref.id)])
      if (name) names.set(name, at)
  })
  statement.refs.forEach((ref, at) => {
    if (ref.type !== "claim" || !ref.feature_id) return
    for (const name of [ref.label, nameOf(ref.feature_id)])
      if (name && !names.has(name)) names.set(name, at)
  })
  return names
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

function piecesOf(text: string, names: Map<string, number>): AnswerPiece[] {
  const longest = [...names.keys()].sort((a, b) => b.length - a.length)
  const parts =
    longest.length > 0
      ? text.split(new RegExp(`(${longest.map(escape).join("|")})`, "g"))
      : [text]
  return parts
    .filter((part) => part !== "")
    .map((part) => {
      const ref = names.get(part)
      return ref === undefined
        ? { text: part, kind: "words", sources: [] }
        : { text: part, kind: "thing", ref, sources: [] }
    })
}

function citedBy(statement: AgentStatement): number[] {
  return statement.refs.flatMap((ref, at) =>
    ref.type === "claim" && ref.source && !isByHand(ref.source) ? [at] : []
  )
}

export function linesOf(
  statement: AgentStatement,
  nameOf: NameOf
): AnswerLine[] {
  if (statement.lines?.length) return statement.lines
  const names = namesIn(statement, nameOf)
  const lines: AnswerLine[] = statement.text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const item = line.startsWith(ITEM)
      return {
        item,
        pieces: piecesOf(item ? line.slice(ITEM.length) : line, names),
      }
    })
  const last = lines.at(-1)?.pieces.at(-1)
  if (last) last.sources = citedBy(statement)
  return lines
}
