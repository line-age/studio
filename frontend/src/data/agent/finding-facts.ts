import { z } from "zod"

export const findingFact = z.enum(["owner", "diameter", "built"])
