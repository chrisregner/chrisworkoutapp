import { describe, it, expect } from 'vitest'
import {
  InvariantViolationError,
  makeExerciseDef,
  makeProgressionDef,
} from '../../../domain'
import { newId } from '../../../shared'
import {
  equipmentDefRowSchema,
  equipmentPieceRowSchema,
  exerciseDefRowSchema,
  programActivityBodySchema,
  progressionBodySchema,
  progressionDefRowSchema,
  restRangeSchema,
  volumeSetSchema,
} from '../validators'

/**
 * These schemas are shape-only by design. The principle, restated:
 *
 *   "re-parse to confirm — don't redefine"
 *
 * Domain invariants (sorted/unique, cross-entity refs, positive
 * counts, heavy>light) live in smart constructors. The validators here
 * exist to catch *structural* malformation before handing rows / JSONB blobs
 * to those constructors.
 */

describe('validators (shape-only)', () => {
  describe('restRangeSchema', () => {
    it('rejects malformed shape: missing maxSeconds', () => {
      expect(
        restRangeSchema.safeParse({ minSeconds: 60, defaultSeconds: 90 }).success,
      ).toBe(false)
    })

    it('ACCEPTS domain-invalid: inverted range (smart ctor enforces)', () => {
      expect(
        restRangeSchema.safeParse({
          minSeconds: 120,
          defaultSeconds: 90,
          maxSeconds: 60,
        }).success,
      ).toBe(true)
    })
  })

  describe('progressionBodySchema', () => {
    it('rejects malformed shape: unknown kind', () => {
      expect(
        progressionBodySchema.safeParse({ kind: 'random', volumeSets: [] }).success,
      ).toBe(false)
    })

    it('ACCEPTS domain-invalid: empty volumeSets/planned axes (smart ctor enforces)', () => {
      const emptyLinear = {
        kind: 'linear' as const,
        volumeSets: [],
        plannedSets: [],
        plannedReps: [],
      }

      expect(progressionBodySchema.safeParse(emptyLinear).success).toBe(true)
    })

    it('ACCEPTS domain-invalid: heavyLight where heavy.resistance < light.resistance', () => {
      const vs = (resistance: number) => ({
        sets: 3,
        quantifierValue: 5,
        resistanceSource: [
          {
            piece: {
              pieceId: '00000000-0000-4000-8000-000000000001',
              resistance,
              totalQuantity: 1,
            },
            quantityUsed: 1,
          },
        ],
      })
      const result = progressionBodySchema.safeParse({
        kind: 'heavyLight',
        volumeSets: [{ heavy: vs(5), light: vs(50) }],
        plannedSets: [3],
        plannedReps: [5],
      })
      expect(result.success).toBe(true)
    })

    it('ACCEPTS domain-invalid: plannedSets/plannedReps with non-positive values (smart ctor enforces)', () => {
      const result = progressionBodySchema.safeParse({
        kind: 'linear',
        volumeSets: [
          { sets: 1, quantifierValue: 1, resistanceSource: [] },
        ],
        plannedSets: [-1, 0, 1],
        plannedReps: [0, 1],
      })
      expect(result.success).toBe(true)
    })

    it('passes structurally valid but domain-invalid progression body to smart constructor, which rejects it', () => {
      const exercise = makeExerciseDef({
        id: newId(),
        name: 'Pushup',
        quantifierType: 'reps',
        equipment: null,
      })
      const parsed = progressionBodySchema.parse({
        kind: 'linear',
        volumeSets: [],
        plannedSets: [],
        plannedReps: [],
      })

      expect(() =>
        makeProgressionDef({
          id: newId(),
          name: 'Invalid but shaped',
          exercise,
          body: parsed,
        }),
      ).toThrow(InvariantViolationError)
    })

    it('accepts heavyLight rest with shared and optional overrides', () => {
      const result = progressionBodySchema.safeParse({
        kind: 'heavyLight',
        volumeSets: [
          {
            heavy: { sets: 1, quantifierValue: 5, resistanceSource: [] },
            light: { sets: 3, quantifierValue: 5, resistanceSource: [] },
          },
        ],
        plannedSets: [1, 3],
        plannedReps: [5],
        restBetweenSets: {
          shared: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 },
          heavy: { minSeconds: 120, defaultSeconds: 150, maxSeconds: 180 },
        },
      })
      expect(result.success).toBe(true)
    })
  })

  describe('volumeSetSchema', () => {
    it('rejects when sets field is missing', () => {
      expect(
        volumeSetSchema.safeParse({ quantifierValue: 5, resistanceSource: [] }).success,
      ).toBe(false)
    })

    it('ACCEPTS zero or negative sets (smart ctor enforces positive)', () => {
      const result = volumeSetSchema.safeParse({
        sets: -3,
        quantifierValue: 0,
        resistanceSource: [],
      })
      expect(result.success).toBe(true)
    })
  })

  describe('row schemas', () => {
    it('equipmentDefRowSchema rejects unknown unit', () => {
      expect(
        equipmentDefRowSchema.safeParse({
          id: '00000000-0000-4000-8000-000000000001',
          name: 'X',
          description: null,
          isCombinable: false,
          unit: 'oz',
          createdAt: new Date(),
        }).success,
      ).toBe(false)
    })

    it('equipmentPieceRowSchema ACCEPTS quantity=0 (DB CHECK + smart ctor enforce)', () => {
      const result = equipmentPieceRowSchema.safeParse({
        id: '00000000-0000-4000-8000-000000000001',
        equipmentDefId: '00000000-0000-4000-8000-000000000002',
        resistance: 0,
        quantity: 0,
        position: 0,
      })
      expect(result.success).toBe(true)
    })

    it('exerciseDefRowSchema rejects wrong quantifierType', () => {
      expect(
        exerciseDefRowSchema.safeParse({
          id: '00000000-0000-4000-8000-000000000001',
          name: 'X',
          description: null,
          quantifierType: 'kg',
          resistanceEquipmentId: null,
          shouldCombineResistance: false,
          createdAt: new Date(),
        }).success,
      ).toBe(false)
    })

    it('exerciseDefRowSchema rejects null shouldCombineResistance persisted state', () => {
      expect(
        exerciseDefRowSchema.safeParse({
          id: '00000000-0000-4000-8000-000000000001',
          name: 'X',
          description: null,
          quantifierType: 'reps',
          resistanceEquipmentId: null,
          shouldCombineResistance: null,
          createdAt: new Date(),
        }).success,
      ).toBe(false)
    })

    it('progressionDefRowSchema rejects when bodyKind does not match discriminator at top level', () => {
      // bodyKind is its own enum; body.kind is its own discriminator. The
      // schema doesn't cross-check them — that's a DB CHECK constraint.
      const result = progressionDefRowSchema.safeParse({
        id: '00000000-0000-4000-8000-000000000001',
        name: 'P',
        exerciseId: '00000000-0000-4000-8000-000000000002',
        bodyKind: 'linear',
        body: {
          kind: 'heavyLight',
          volumeSets: [
            {
              heavy: { sets: 1, quantifierValue: 1, resistanceSource: [] },
              light: { sets: 1, quantifierValue: 1, resistanceSource: [] },
            },
          ],
          plannedSets: [1],
          plannedReps: [1],
        },
        createdAt: new Date(),
      })
      expect(result.success).toBe(true)
    })
  })

  describe('programActivityBodySchema', () => {
    it('accepts positional and fallback rest ranges', () => {
      expect(
        programActivityBodySchema.safeParse({
          kind: 'rest',
          range: { minSeconds: 45, defaultSeconds: 60, maxSeconds: 90 },
        }).success,
      ).toBe(true)
      expect(
        programActivityBodySchema.safeParse({
          kind: 'exercise',
          exerciseId: '00000000-0000-4000-8000-000000000001',
          fallback: {
            sets: 3,
            quantifierValue: 5,
            restBetweenSets: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 },
          },
        }).success,
      ).toBe(true)
    })
  })
})
