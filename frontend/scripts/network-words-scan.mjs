/*
 * Finds text a person reads that names one network's word for a line
 * ("pipeline") or its size fact ("Diameter") outside the one file that may:
 * src/data/network-words.ts. Used by src/data/network-words.guard.test.ts, and
 * runnable on its own: `node scripts/network-words-scan.mjs`.
 *
 * Text is a string literal, a template's text or JSX text. A name in code is
 * not text: "pipelines", "edit-pipeline", "pipeline-search" (lower case, no
 * space) stay as they are, except as the word handed to `plural()`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import ts from "typescript"

const ROOT = resolve(fileURLToPath(import.meta.url), "../..")

/** Files whose text is not shown: it is sent to the Agent, or is this rule. */
export const ALLOWED = [
  "src/data/network-words.ts",
  "src/data/question.ts",
  "src/data/session-context.ts",
]

const WORD = /pipeline|diameter/i
/** A name in code: lower case, joined by hyphens or colons, no space. */
const CODE_NAME = /^[a-z0-9:_-][A-Za-z0-9:_-]*$|^$/

function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return filesUnder(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

const isTested = (path) =>
  /\.(test|stories)\.tsx?$/.test(path) ||
  path.includes("/test/") ||
  path.includes("/components/ui/")

/** Whether a string node is only a name in code. */
function isCodeName(node, text) {
  if (!CODE_NAME.test(text)) return false
  const call = node.parent
  return !(
    ts.isCallExpression(call) &&
    ts.isIdentifier(call.expression) &&
    call.expression.text === "plural"
  )
}

/** Every piece of person-read text in `source` that names the word. */
export function scan(path, source) {
  const file = ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
  const found = []
  const lines = source.split("\n")
  const add = (node, text) => {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart())
    // Text that is not the network's word says so, and why: `// words: ...`.
    if (/\/\/ words: /.test(lines[line])) return
    found.push({ line: line + 1, text: text.trim().replace(/\s+/g, " ") })
  }
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return
    // A type's member, an object's key or a JSX attribute's name is code.
    if (ts.isLiteralTypeNode(node)) return
    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      WORD.test(node.text) &&
      !isCodeName(node, node.text) &&
      !(ts.isPropertyAssignment(node.parent) && node.parent.name === node)
    ) {
      add(node, node.text)
    } else if (ts.isTemplateExpression(node)) {
      const parts = [node.head, ...node.templateSpans.map((s) => s.literal)]
      const text = parts.map((p) => p.text).join("{}")
      if (parts.some((p) => WORD.test(p.text) && !CODE_NAME.test(p.text)))
        add(node, text)
    } else if (ts.isJsxText(node) && WORD.test(node.text)) {
      add(node, node.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

export function scanAll() {
  return filesUnder(join(ROOT, "src"))
    .map((path) => relative(ROOT, path))
    .filter((path) => !isTested(path) && !ALLOWED.includes(path))
    .flatMap((path) =>
      scan(path, readFileSync(join(ROOT, path), "utf8")).map((hit) => ({
        path,
        ...hit,
      }))
    )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hits = scanAll()
  for (const hit of hits) console.log(`${hit.path}:${hit.line}: ${hit.text}`)
  console.log(
    `${hits.length} in ${new Set(hits.map((h) => h.path)).size} files`
  )
}
