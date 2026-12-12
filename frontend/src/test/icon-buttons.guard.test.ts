import ts from "typescript"
import { describe, expect, it } from "vitest"

import { readSource, sourceFiles } from "./source-files"

/*
 * An icon-only button always has a spoken name (docs/design-system.md,
 * "Icons"; plan 008, 3.2). Every <Button size="icon…"> names itself with
 * aria-label or aria-labelledby, or holds sr-only words. Read with the
 * TypeScript parser, so a tag written over several lines is one tag. A
 * Button given as a host's render prop may take the host's name. A
 * spread ({...props}) passes: the name comes from the caller, whose own
 * button this check reads.
 */

const NAMED = new Set(["aria-label", "aria-labelledby"])

function tagName(node: ts.JsxOpeningLikeElement): string {
  return node.tagName.getText()
}

function isIconSize(attribute: ts.JsxAttributeLike): boolean {
  if (!ts.isJsxAttribute(attribute)) return false
  if (attribute.name.getText() !== "size") return false
  const value = attribute.initializer
  if (!value) return false
  // size="icon-sm", or size={wide ? "icon" : "icon-sm"}: any icon size.
  return /["'`]icon/.test(value.getText())
}

function namesItself(node: ts.JsxOpeningLikeElement): boolean {
  return node.attributes.properties.some(
    (a) =>
      ts.isJsxSpreadAttribute(a) ||
      (ts.isJsxAttribute(a) && NAMED.has(a.name.getText()))
  )
}

function holdsHiddenWords(node: ts.JsxOpeningLikeElement): boolean {
  const element = node.parent
  if (!ts.isJsxElement(element)) return false
  return element.children.some((child) => /\bsr-only\b/.test(child.getText()))
}

/**
 * The element whose name the button takes: itself, or, when it is a host's
 * render prop (<Dialog.Close render={<Button size="icon-sm" />}>), the host.
 */
function owner(node: ts.JsxOpeningLikeElement): ts.JsxOpeningLikeElement {
  let up: ts.Node = node.parent
  if (ts.isJsxElement(up)) up = up.parent
  while (ts.isParenthesizedExpression(up) || ts.isJsxExpression(up)) {
    up = up.parent
  }
  if (!ts.isJsxAttribute(up) || up.name.getText() !== "render") return node
  const host = up.parent.parent
  return ts.isJsxOpeningElement(host) || ts.isJsxSelfClosingElement(host)
    ? host
    : node
}

function unnamedIconButtons(files: Record<string, string>): string[] {
  const found: string[] = []
  for (const [path, text] of Object.entries(files)) {
    const source = ts.createSourceFile(
      path,
      text,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    )
    const visit = (node: ts.Node) => {
      if (
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        tagName(node) === "Button" &&
        node.attributes.properties.some(isIconSize) &&
        ![node, owner(node)].some((n) => namesItself(n) || holdsHiddenWords(n))
      ) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart())
        found.push(`${path}:${line + 1}`)
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return found
}

const checked = sourceFiles().filter(
  (file) => file.endsWith(".tsx") && !/\.test\.tsx$/.test(file)
)

describe("icon buttons", () => {
  it("every icon-only button has a spoken name", () => {
    const files = Object.fromEntries(checked.map((f) => [f, readSource(f)]))
    expect(unnamedIconButtons(files)).toEqual([])
  })

  it("an icon button with no name is caught", () => {
    const planted = [
      'const a = <Button size="icon" aria-label="Close"><Icon /></Button>',
      "const b = (",
      "  <Button",
      '    variant="ghost"',
      '    size="icon-sm"',
      "    onClick={() => close()}",
      "  >",
      '    <Icon name="x" />',
      "  </Button>",
      ")",
      'const c = <Button size="icon"><span className="sr-only">Close</span></Button>',
      'const d = <Button size={wide ? "icon" : "icon-sm"} />',
      'const e = <Button size="sm">Close</Button>',
      'const f = <Button size="icon" {...props} />',
      'const g = <Close render={<Button size="icon-sm" />}><span className="sr-only">Close</span></Close>',
      'const h = <Remove render={<Button size="icon-xs" />} aria-label="Remove" />',
      'const i = <Remove render={<Button size="icon-xs" />} />',
      'const j = <Trigger render={<Button size="icon" aria-label="Map key" />} />',
    ].join("\n")
    expect(unnamedIconButtons({ "planted.tsx": planted })).toEqual([
      "planted.tsx:3",
      "planted.tsx:12",
      "planted.tsx:17",
    ])
  })
})
