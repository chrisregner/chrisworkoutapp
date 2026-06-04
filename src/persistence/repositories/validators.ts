import { z } from 'zod'

/**
 * Shape-only Zod schemas. Domain invariants (min<=max, sorted, unique, cross-entity)
 * are NOT enforced here — smart constructors own that. These exist solely to
 * confirm the shape of untrusted JSONB blobs and DB rows before handing them off.
 *
 * Rule of thumb when adding constraints: if the smart constructor would crash
 * (not throw a clean InvariantViolation) on absence of the constraint, encode
 * it here. Otherwise defer to the smart constructor.
 */

// ---------- JSONB body schemas ----------

export const pieceSnapshotSchema = z.object({
  pieceId: z.uuid().optional(),
  resistance: z.number(),
  totalQuantity: z.number(),
})

export const volumeSetSchema = z.object({
  sets: z.number(),
  quantifierValue: z.number(),
  resistanceSource: z.array(
    z.object({
      piece: pieceSnapshotSchema,
      quantityUsed: z.number(),
    }),
  ),
})

export const restRangeSchema = z.object({
  minSeconds: z.number(),
  defaultSeconds: z.number(),
  maxSeconds: z.number(),
})

const heavyLightRestSchema = z.object({
  shared: restRangeSchema,
  heavy: restRangeSchema.optional(),
  light: restRangeSchema.optional(),
})

// `volumeSets`, `plannedSets`, and `plannedReps` are arrays as a shape concern.
// Their non-empty and positive-int rules are domain invariants enforced by
// `makeProgressionDef`.
export const progressionBodySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('linear'),
    volumeSets: z.array(volumeSetSchema),
    plannedSets: z.array(z.number()),
    plannedReps: z.array(z.number()),
    restBetweenSets: restRangeSchema.optional(),
  }),
  z.object({
    kind: z.literal('heavyLight'),
    volumeSets: z.array(z.object({ heavy: volumeSetSchema, light: volumeSetSchema })),
    plannedSets: z.array(z.number()),
    plannedReps: z.array(z.number()),
    restBetweenSets: heavyLightRestSchema.optional(),
  }),
])

// ---------- Row schemas (shape-only: column types + null/non-null) ----------

export const equipmentDefRowSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  isCombinable: z.boolean(),
  unit: z.enum(['kg', 'lb']),
  createdAt: z.date(),
})

export const equipmentPieceRowSchema = z.object({
  id: z.uuid(),
  equipmentDefId: z.uuid(),
  resistance: z.number(),
  quantity: z.number(),
  position: z.number(),
})

export const exerciseDefRowSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  quantifierType: z.enum(['reps', 'seconds']),
  resistanceEquipmentId: z.uuid().nullable(),
  shouldCombineResistance: z.boolean(),
  createdAt: z.date(),
})

export const progressionDefRowSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  exerciseId: z.uuid(),
  bodyKind: z.enum(['linear', 'heavyLight']),
  body: progressionBodySchema,
  createdAt: z.date(),
})

// ---------- Presentation-only schemas ----------

const sortColumnSchema = z.enum(['resistance', 'sets', 'reps'])
const sortDirectionSchema = z.enum(['asc', 'desc'])

/**
 * Sort order is a presentation concern. No domain smart constructor — the
 * schema itself is the only validation. Shape: array of { column, direction }
 * entries. Order matters (primary sort first).
 */
export const sortOrderSchema = z.array(
  z.object({
    column: sortColumnSchema,
    direction: sortDirectionSchema,
  }),
)

export const progressionViewStateRowSchema = z.object({
  progressionDefId: z.uuid(),
  sortOrder: sortOrderSchema,
})

// ---------- Program schemas ----------

export const programActivityBodySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('rest'),
    range: restRangeSchema,
    label: z.string().optional(),
  }),
  z.object({
    kind: z.literal('exercise'),
    exerciseId: z.uuid(),
    role: z.enum(['warmup', 'main', 'cooldown']).optional(),
    progressionId: z.uuid().optional(),
    hlPick: z.enum(['heavy', 'light']).optional(),
    fallback: z
      .object({
        sets: z.number(),
        quantifierValue: z.number(),
        restBetweenSets: restRangeSchema.optional(),
      })
      .optional(),
  }),
])

export const programDefRowSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  createdAt: z.date(),
})

export const programMicrocycleRowSchema = z.object({
  id: z.uuid(),
  programId: z.uuid(),
  cycleIndex: z.number(),
  label: z.string().nullable(),
})

export const programDayRowSchema = z.object({
  id: z.uuid(),
  microcycleId: z.uuid(),
  dayIndex: z.number(),
  label: z.string().nullable(),
})

export const programActivityRowSchema = z.object({
  id: z.uuid(),
  dayId: z.uuid(),
  position: z.number(),
  kind: z.enum(['rest', 'exercise']),
  body: programActivityBodySchema,
})
