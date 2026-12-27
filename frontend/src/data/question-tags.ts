import { z } from "zod"

const questionTag = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  kind: z.enum(["section", "sections", "pipeline"]), // words: a key
  ids: z.array(z.string()),
})
export type QuestionTag = z.infer<typeof questionTag>

export function readTags(value: unknown, words: string): QuestionTag[] {
  const read = questionTag.array().safeParse(value)
  if (!read.success) return []
  return read.data.filter(
    (tag) => tag.start < tag.end && tag.end <= words.length
  )
}
