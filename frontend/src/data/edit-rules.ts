import { z } from "zod"

import contract from "./attribute-rules.json"

/*
 * What a claim's value may be, and so what a person can type in Edit:
 * `attribute-rules.json`, Studio's one rules file. It is store's attribute
 * registry (value type, enum words, feature kinds, networks; store's
 * `lineage_model.ATTRIBUTES`) plus limits store does not enforce yet: a
 * quantity's units and its lower bound. The Agent service checks its
 * proposals against the same file (`agent/contract/attribute-rules.json`; a
 * test keeps the two copies equal). Change both copies together, and follow
 * store's registry when it changes. Every check of a typed value goes
 * through here.
 */

const ruleSchema = z.object({
  key: z.string(),
  value_type: z.enum(["text", "quantity", "enum", "geometry", "feature"]),
  cardinality: z.enum(["one", "many"]),
  feature_kinds: z.array(z.string()),
  networks: z.array(z.string()).nullable(),
  enum_values: z.array(z.string()).nullable(),
  units: z.array(z.string()).nullable(),
  min_value: z.number().nullable(),
  /** One value for a section's whole life: two different ones disagree whatever their years. */
  fixed_for_life: z.boolean(),
  /** A quantity's unit for comparing, and how many of each unit make one of it. */
  base_unit: z.string().nullable(),
  unit_factors: z.record(z.string(), z.number()).nullable(),
})

/** One attribute as store's registry has it. */
type AttributeRule = z.infer<typeof ruleSchema>

const RULES: ReadonlyMap<string, AttributeRule> = new Map(
  z
    .object({ attributes: z.array(ruleSchema) })
    .parse(contract)
    .attributes.map((rule) => [rule.key, rule])
)

/** Store's rule for an attribute key, if store has one. */
export function ruleFor(key: string): AttributeRule | undefined {
  return RULES.get(key)
}

/** Sizes compare to a thousandth of the base unit, as store does: 254 mm is 10 in. */
const BASE_UNIT_PLACES = 1000

/**
 * A quantity in its attribute's base unit (the rules file's first unit), as store
 * works it out; null when the attribute is not converted or the unit is not
 * one it converts (a value written without a unit).
 */
export function inBaseUnit(
  key: string,
  num: number,
  unit: string | null
): number | null {
  const factor = unit === null ? undefined : ruleFor(key)?.unit_factors?.[unit]
  if (factor === undefined) return null
  return Math.round((num / factor) * BASE_UNIT_PLACES) / BASE_UNIT_PLACES
}

/** A value as a claim carries it in a bundle. */
type StoreValue =
  { value_text: string } | { value_num: number; value_unit: string | null }

/**
 * Whether a person can type this attribute's value. A geometry is drawn and
 * a feature is picked, never typed; an enum is chosen from store's words
 * (`wordsFor`).
 */
export function isTyped(rule: AttributeRule): boolean {
  return rule.value_type === "text" || rule.value_type === "quantity"
}

/** Store's words for an attribute a person picks a word for; none for any other. */
export function wordsFor(key: string): readonly string[] {
  return ruleFor(key)?.enum_values ?? []
}

/** Whether the rule lets a claim sit on this kind of feature in this network. */
export function appliesTo(
  rule: AttributeRule,
  feature: { kind: string; network?: string }
): boolean {
  return (
    rule.feature_kinds.includes(feature.kind) &&
    (rule.networks === null ||
      feature.network === undefined ||
      rule.networks.includes(feature.network))
  )
}

const NUMBER_AND_UNIT = /^(-?\d+(?:\.\d+)?)\s*(.*)$/

function quantitySchema(rule: AttributeRule) {
  const example = `12${rule.units ? ` ${rule.units[0]}` : ""}`
  return z
    .string()
    .trim()
    .transform((text, ctx) => {
      const match = NUMBER_AND_UNIT.exec(text)
      if (!match) {
        ctx.addIssue({
          code: "custom",
          message: `Give a number${rule.units ? " and a unit" : ""}, like ${example}.`,
        })
        return z.NEVER
      }
      // The text is trimmed and \s* took the gap: what is left is the unit.
      const unit = match[2] || null
      if (rule.units && !rule.units.includes(unit ?? "")) {
        ctx.addIssue({
          code: "custom",
          message: `Give the unit: ${rule.units.join(" or ")}.`,
        })
        return z.NEVER
      }
      const value = Number(match[1])
      if (value <= (rule.min_value ?? -Infinity)) {
        ctx.addIssue({
          code: "custom",
          message: `Must be more than ${rule.min_value}.`,
        })
        return z.NEVER
      }
      return { value_num: value, value_unit: unit }
    })
}

/**
 * The zod schema for what a person types for one attribute: it parses the
 * text into the value store takes, or fails with words to show under the
 * field. Undefined when the value is not typed (see `isTyped`).
 */
export function typedValueSchema(
  rule: AttributeRule
): z.ZodType<StoreValue, string> | undefined {
  if (rule.value_type === "quantity") return quantitySchema(rule)
  if (rule.value_type === "text") {
    return z
      .string()
      .trim()
      .min(1, "Give a value.")
      .transform((text) => ({ value_text: text }))
  }
  return undefined
}

/** The same for a value typed or chosen: an enum takes one of store's words. */
export function readStated(
  key: string,
  text: string
): ReturnType<typeof readTyped> {
  return ruleFor(key)?.enum_values?.includes(text)
    ? { ok: true, value: { value_text: text } }
    : readTyped(key, text)
}

/** What typed text comes to for an attribute key: its value, or why not. */
export function readTyped(
  key: string,
  text: string
): { ok: true; value: StoreValue } | { ok: false; message: string } {
  const rule = ruleFor(key)
  const schema = rule && typedValueSchema(rule)
  if (!schema) return { ok: false, message: `${key} is not typed.` }
  const result = schema.safeParse(text)
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, message: result.error.issues[0].message }
}
