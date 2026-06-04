# Architecture Audit Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all 13 architecture audit issues from `docs/prompts/architecture-audit-issues` and update project guidance so the same pattern drift is caught in future work.

**Architecture:** Preserve the existing `ui -> app -> domain <- persistence` direction. Keep domain invariants in smart constructors, keep presentation state outside domain aggregates, make persistence reads strict at shape boundaries, and move UI-facing presentation contracts out of persistence repository files.

**Tech Stack:** TypeScript, React, Mantine, TanStack Query v5, Drizzle, PGLite, Zod, Vitest, React Testing Library.

---

## Preconditions

- Work only in `/home/chris/dev/chrisworkoutapp/.worktrees/architecture-sweep`.
- Do not stage or commit unless the user explicitly asks. Treat task boundaries as review checkpoints.
- `rg` may be unavailable in this environment; use `grep -R` / `find` if needed.
- Follow `.agents/skills/chrisworkoutapp-architecture/SKILL.md` and `.agents/skills/chrisworkoutapp-testing/SKILL.md`.

## File Structure

- Modify `src/app/definitions.service.ts`: remove live equipment-piece validation for progression snapshot `pieceId`s; import sort-order type from an app-safe boundary.
- Create `src/shared/progressionViewState.ts`: app/UI-safe presentation-state contract for `SortColumn`, `SortDirection`, and `SortOrder`. This lives in `shared` because both `persistence` and `ui/app` need the shape; persistence must not import from `app`.
- Modify `src/shared/index.ts`: export the new presentation-state contract.
- Modify `src/app/index.ts`: optionally re-export the shared presentation-state contract for UI imports that already use `src/app`.
- Modify `src/app/__tests__/definitions.service.test.ts`: replace old unknown-piece expectation with historical snapshot acceptance tests and domain invariant rejection.
- Modify `src/persistence/schema.ts`: make `exercise_defs.should_combine_resistance` non-null in Drizzle schema; import sort-order persisted type from app boundary or keep persisted alias aligned without exporting UI contract from repo.
- Add `src/persistence/migrations/0007_strict_should_combine_resistance.sql`: backfill nulls and make the column `NOT NULL`.
- Modify `src/persistence/client.test.ts`: expect migration version `7`; add upgrade test proving nulls become `false` and the column is non-null.
- Modify `src/persistence/repositories/validators.ts`: remove `.min(1)` from `progressionBodySchema` arrays; make `exerciseDefRowSchema.shouldCombineResistance` a non-null boolean; update shape-only comments.
- Modify `src/persistence/repositories/__tests__/validators.test.ts`: replace old empty-array rejection expectations with Zod-accepts/smart-constructor-rejects expectations; add strict row boolean expectation.
- Modify `src/persistence/repositories/mappers.ts`: remove `?? false` from `rowToExerciseDef`; throw `EntityNotFoundError` for missing program exercise and progression refs.
- Modify `src/persistence/repositories/exercise.repo.ts`: replace `.filter(Boolean) as string[]` with a named type guard.
- Modify `src/persistence/repositories/program.repo.ts`: remove `program.id!` by using the materialized row id.
- Modify `src/persistence/repositories/progressionViewState.repo.ts`: import/export `SortOrder` from `src/shared/progressionViewState.ts` instead of defining UI-visible types in the repo.
- Modify `src/persistence/repositories/__tests__/exercise.repo.test.ts`: add malformed-null persisted-state read test.
- Modify `src/persistence/repositories/__tests__/program.repo.test.ts`: make missing progression ref assertions check the thrown entity type/id, not only instance.
- Modify `src/ui/providers/AppServicesProvider.tsx`: import `SortOrder` from app boundary.
- Modify `src/ui/features/progression/progressionInvalidations.ts`: remove deleted progression view-state cache on progression delete.
- Modify `src/ui/features/progression/useDeleteProgression.ts`: pass deleted progression id into the invalidation helper.
- Modify `src/ui/features/progression/DeleteProgressionModal.tsx`: no behavioral change expected; confirm mutation still passes id.
- Modify `src/ui/features/progression/progressionKeys.ts`: keep view-state key but make types consume app-safe `ProgressionViewStateRepo`.
- Modify `src/ui/features/progression/useProgressionSortOrder.ts`: import `SortOrder` from app boundary and remove persistence repo import.
- Modify `src/ui/features/progression/useProgressionsByExercise.ts`: support nullable ids / `enabled` options for program editor usage.
- Modify `src/ui/features/progression/saveProgressionState.ts` and `src/ui/features/progression/ResistanceSection.tsx`: use UI boundary helpers for branded numeric/id erasure in production progression UI.
- Modify `src/ui/features/program/programKeys.ts`: add concrete `list()` key and update `programQueries.list`.
- Modify `src/ui/features/program/programInvalidations.ts`: use `programKeys.list()`.
- Modify `src/ui/features/program/usePrograms.ts`: use boundary helper for program id in success callback; allow nullable detail route id if desired.
- Modify `src/ui/features/program/ProgramEditPage.tsx`: use UI boundary helpers and route-id guard; remove broad `as SlotRole` / Heavy-Light casts.
- Modify `src/ui/features/program/components/ExerciseActivityEditor.tsx`: use `useExerciseList`, `useProgressionsByExercise`, and type guards instead of direct `useQuery`.
- Modify `src/ui/features/exercise/SaveExerciseModal.tsx`, `CountingSection.tsx`, `EquipmentSection.tsx`: export/use concrete exercise form values instead of `UseFormReturnType<any>`.
- Create `src/ui/boundaries/domainValues.ts`: UI-only helpers for branded primitive erasure and Mantine select/radio value narrowing.
- Add or modify focused UI tests in `src/ui/features/progression/__tests__/DeleteProgressionModal.test.tsx` and `src/ui/features/program/__tests__/ProgramEditPage.test.tsx` only for user-observable behaviors.
- Modify `AGENTS.md`, `CLAUDE.md`, `.agents/skills/chrisworkoutapp-architecture/SKILL.md`, `.agents/skills/chrisworkoutapp-testing/SKILL.md`, `.agents/skills/finish-development-work/SKILL.md`: codify sibling sweeps, snapshot semantics, Zod shape-only validators, sort-order boundary, UI cast helpers, and transaction ownership.

### Sibling Sweep Search Terms

Run these before and after implementation and record results in the final report:

```bash
grep -R "collectResistanceSources\|equipmentPiece" -n src/app src/persistence src/ui
grep -R "\.min(1)" -n src/persistence/repositories
grep -R "shouldCombineResistance.*??\|should_combine_resistance" -n src
grep -R "filter(Boolean)" -n src
grep -R "id!" -n src
grep -R "programKeys\.lists()\|programKeys\.list()" -n src/ui/features/program
grep -R "useQuery(" -n src/ui/features/program
grep -R "persistence/repositories/progressionViewState.repo\|type SortOrder" -n src
grep -R "UseFormReturnType<any>" -n src
grep -R " as SlotRole\| as 'heavy'\| as 'light'\| as string\| as number" -n src/ui/features/program src/ui/features/progression
```

## Task 1: Progression Snapshot Semantics in App Service

**Files:**
- Modify: `src/app/definitions.service.ts`
- Modify: `src/app/__tests__/definitions.service.test.ts`

- [ ] **Step 1: Replace the old unknown-piece regression test**

In `src/app/__tests__/definitions.service.test.ts`, remove `it('createProgression with unknown pieceId throws EntityNotFoundError', ...)` and add these tests near the other progression service tests:

```ts
it('createProgression accepts historical snapshot pieceIds that are no longer live equipment pieces', async () => {
  const db = await makeTestDb()
  const service = freshService(db)

  const eq = await service.createEquipment({
    name: 'Plates',
    isCombinable: true,
    unit: 'kg',
    pieces: [{ resistance: 5, quantity: 4, position: 0 }],
  })
  const ex = await service.createExercise({
    name: 'Squat',
    quantifierType: 'reps',
    equipmentId: eq.id as string,
    shouldCombineResistance: true,
  })

  const created = await service.createProgression({
    name: 'Historical progression',
    exerciseId: ex.id as string,
    body: {
      kind: 'linear',
      volumeSets: [{
        sets: 3,
        quantifierValue: 5,
        resistanceSource: [{
          piece: { pieceId: newId(), resistance: 5, totalQuantity: 4 },
          quantityUsed: 1,
        }],
      }],
      plannedSets: [3],
      plannedReps: [5],
    },
  })

  expect(created.body.kind).toBe('linear')
  if (created.body.kind === 'linear') {
    expect(created.body.volumeSets[0]!.resistanceSource[0]!.piece.resistance).toBe(5)
  }
})

it('updateProgression accepts historical snapshot pieceIds after equipment pieces changed', async () => {
  const db = await makeTestDb()
  const service = freshService(db)

  const eq = await service.createEquipment({
    name: 'Kettlebells',
    isCombinable: false,
    unit: 'kg',
    pieces: [{ resistance: 16, quantity: 1, position: 0 }],
  })
  const originalPiece = eq.pieces[0]!
  const ex = await service.createExercise({
    name: 'Swing',
    quantifierType: 'reps',
    equipmentId: eq.id as string,
  })
  const progression = await service.createProgression({
    name: 'Old swing',
    exerciseId: ex.id as string,
    body: {
      kind: 'linear',
      volumeSets: [{
        sets: 3,
        quantifierValue: 10,
        resistanceSource: [{
          piece: {
            pieceId: originalPiece.id as string,
            resistance: originalPiece.resistance as number,
            totalQuantity: originalPiece.quantity as number,
          },
          quantityUsed: 1,
        }],
      }],
      plannedSets: [3],
      plannedReps: [10],
    },
  })

  await service.updateEquipment(eq.id as string, {
    name: 'Kettlebells changed',
    isCombinable: false,
    unit: 'kg',
    pieces: [{ resistance: 20, quantity: 1, position: 0 }],
  })

  const updated = await service.updateProgression(progression.id as string, {
    name: 'Old swing edited',
    exerciseId: ex.id as string,
    body: {
      kind: 'linear',
      volumeSets: [{
        sets: 3,
        quantifierValue: 10,
        resistanceSource: [{
          piece: {
            pieceId: originalPiece.id as string,
            resistance: originalPiece.resistance as number,
            totalQuantity: originalPiece.quantity as number,
          },
          quantityUsed: 1,
        }],
      }],
      plannedSets: [3],
      plannedReps: [10],
    },
  })

  expect(updated.name).toBe('Old swing edited')
})

it('createProgression still rejects true domain-invalid resistance snapshots', async () => {
  const db = await makeTestDb()
  const service = freshService(db)
  const eq = await service.createEquipment({
    name: 'Plates',
    isCombinable: true,
    unit: 'kg',
    pieces: [{ resistance: 5, quantity: 4, position: 0 }],
  })
  const ex = await service.createExercise({
    name: 'Squat',
    quantifierType: 'reps',
    equipmentId: eq.id as string,
    shouldCombineResistance: true,
  })

  await expect(
    service.createProgression({
      name: 'Bad snapshot',
      exerciseId: ex.id as string,
      body: {
        kind: 'linear',
        volumeSets: [{
          sets: 3,
          quantifierValue: 5,
          resistanceSource: [{
            piece: { pieceId: newId(), resistance: 5, totalQuantity: 1 },
            quantityUsed: 2,
          }],
        }],
        plannedSets: [3],
        plannedReps: [5],
      },
    }),
  ).rejects.toBeInstanceOf(InvariantViolationError)
})
```

- [ ] **Step 2: Run the focused app test and verify failure**

Run:

```bash
pnpm vitest run src/app/__tests__/definitions.service.test.ts
```

Expected: the first two new tests fail with `EntityNotFoundError` from service-side live piece validation.

- [ ] **Step 3: Remove live-piece validation**

In `src/app/definitions.service.ts`, delete both blocks that build `validPieceIds` and loop over `collectResistanceSources(input.body)` in `createProgression` and `updateProgression`. Also delete the now-unused `collectResistanceSources` helper at the bottom of the file.

Keep only these checks before constructing the progression:

```ts
const exercise = await findExerciseDef(this.db, input.exerciseId)
if (!exercise) throw new EntityNotFoundError('exercise', input.exerciseId)
const def = makeProgressionDef({
  id: newId(),
  name: input.name,
  exercise,
  body: input.body,
})
```

For update:

```ts
const existing = await findProgressionDef(this.db, id)
if (!existing) throw new EntityNotFoundError('progression', id)
const exercise = await findExerciseDef(this.db, input.exerciseId)
if (!exercise) throw new EntityNotFoundError('exercise', input.exerciseId)
const def = makeProgressionDef({ id, name: input.name, exercise, body: input.body })
```

- [ ] **Step 4: Sweep for contradictory snapshot live validation**

Run:

```bash
grep -R "collectResistanceSources\|equipmentPiece" -n src/app src/persistence src/ui
```

Expected: no service/repo validation rejects progression snapshot `pieceId`s against live equipment pieces. UI may still use live pieces for authoring options; that is allowed because the UI is creating snapshots from current selections, not validating historical rows.

- [ ] **Step 5: Run focused test again**

Run:

```bash
pnpm vitest run src/app/__tests__/definitions.service.test.ts
```

Expected: PASS.

## Task 2: Shape-Only Progression Validators

**Files:**
- Modify: `src/persistence/repositories/validators.ts`
- Modify: `src/persistence/repositories/__tests__/validators.test.ts`

- [ ] **Step 1: Replace old validator expectations**

In `src/persistence/repositories/__tests__/validators.test.ts`, update imports:

```ts
import { makeExerciseDef, makeProgressionDef, InvariantViolationError } from '../../../domain'
import { newId } from '../../../shared'
```

Replace the empty-array rejection tests under `describe('progressionBodySchema')` with:

```ts
it('ACCEPTS domain-invalid: empty volumeSets/planned axes (smart ctor enforces)', () => {
  const emptyLinear = {
    kind: 'linear' as const,
    volumeSets: [],
    plannedSets: [],
    plannedReps: [],
  }

  expect(progressionBodySchema.safeParse(emptyLinear).success).toBe(true)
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
```

- [ ] **Step 2: Run focused validator tests and verify failure**

Run:

```bash
pnpm vitest run src/persistence/repositories/__tests__/validators.test.ts
```

Expected: fails because `progressionBodySchema` still has `.min(1)`.

- [ ] **Step 3: Remove invariant duplication from Zod**

In `src/persistence/repositories/validators.ts`, replace the progression schema comment with:

```ts
// `volumeSets`, `plannedSets`, and `plannedReps` are arrays as a shape concern.
// Their non-empty and positive-int rules are domain invariants enforced by
// `makeProgressionDef`.
```

Change all three linear arrays and all three heavy/light arrays to plain arrays:

```ts
volumeSets: z.array(volumeSetSchema),
plannedSets: z.array(z.number()),
plannedReps: z.array(z.number()),
```

```ts
volumeSets: z.array(z.object({ heavy: volumeSetSchema, light: volumeSetSchema })),
plannedSets: z.array(z.number()),
plannedReps: z.array(z.number()),
```

- [ ] **Step 4: Sweep for validator invariant drift**

Run:

```bash
grep -R "\.min(1)" -n src/persistence/repositories
```

Expected: no `.min(1)` remains in `progressionBodySchema`. Any remaining `.min(1)` outside progression JSONB parsing must be checked against the shape-only contract before keeping it.

- [ ] **Step 5: Run focused validator tests again**

Run:

```bash
pnpm vitest run src/persistence/repositories/__tests__/validators.test.ts
```

Expected: PASS.

## Task 3: Strict `should_combine_resistance` Persistence Boundary

**Files:**
- Modify: `src/persistence/schema.ts`
- Add: `src/persistence/migrations/0007_strict_should_combine_resistance.sql`
- Modify: `src/persistence/client.test.ts`
- Modify: `src/persistence/repositories/validators.ts`
- Modify: `src/persistence/repositories/mappers.ts`
- Modify: `src/persistence/repositories/__tests__/validators.test.ts`
- Modify: `src/persistence/repositories/__tests__/exercise.repo.test.ts`

- [ ] **Step 1: Add failing validator/repo/migration tests**

In `src/persistence/repositories/__tests__/validators.test.ts`, add under row schemas:

```ts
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
```

In `src/persistence/repositories/__tests__/exercise.repo.test.ts`, add:

```ts
it('rejects malformed rows with null should_combine_resistance instead of normalizing', async () => {
  const db = await makeTestDb()

  await db.execute(sql`
    ALTER TABLE exercise_defs ALTER COLUMN should_combine_resistance DROP NOT NULL
  `)
  await db.execute(sql`
    INSERT INTO exercise_defs (
      id, name, quantifier_type, resistance_equipment_id, should_combine_resistance
    ) VALUES (
      ${newId()}, 'Malformed', 'reps', NULL, NULL
    )
  `)

  await expect(findExerciseDef(db, (await db.execute(sql`
    SELECT id FROM exercise_defs WHERE name = 'Malformed'
  `)).rows[0]!.id as string)).rejects.toThrow()
})
```

If TypeScript complains about `db.execute(...).rows`, split the select into:

```ts
const rows = await db.execute(sql`SELECT id FROM exercise_defs WHERE name = 'Malformed'`)
const id = rows.rows[0]!.id as string
```

In `src/persistence/client.test.ts`, update the fresh DB version expectation to include version `7`, and add:

```ts
it('migration 7 backfills should_combine_resistance and makes it non-null', async () => {
  const db = new PGlite()
  await db.waitReady
  await db.exec(`
    CREATE TABLE schema_version (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE equipment_defs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      is_combinable BOOLEAN NOT NULL,
      unit TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE exercise_defs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      description TEXT,
      quantifier_type TEXT NOT NULL,
      resistance_equipment_id UUID REFERENCES equipment_defs(id) ON DELETE RESTRICT,
      should_combine_resistance BOOLEAN,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    INSERT INTO schema_version (version, name) VALUES
      (0, 'init'),
      (1, 'rename_progression_body_quantities'),
      (2, 'view_state_and_planned_axes'),
      (3, 'remarkable_cammi'),
      (4, 'drop_quantifier_rule_and_selected_pieces'),
      (5, 'program'),
      (6, 'rest_ranges');
    INSERT INTO exercise_defs (id, name, quantifier_type, should_combine_resistance)
    VALUES ('00000000-0000-4000-8000-000000000001', 'Pushup', 'reps', NULL);
  `)

  await runMigrations(db)

  const row = await db.query<{ should_combine_resistance: boolean }>(
    `SELECT should_combine_resistance FROM exercise_defs WHERE id = '00000000-0000-4000-8000-000000000001'`,
  )
  expect(row.rows).toEqual([{ should_combine_resistance: false }])

  const column = await db.query<{ is_nullable: string }>(`
    SELECT is_nullable
    FROM information_schema.columns
    WHERE table_name = 'exercise_defs'
      AND column_name = 'should_combine_resistance'
  `)
  expect(column.rows[0]!.is_nullable).toBe('NO')
})
```

- [ ] **Step 2: Run focused tests and verify failure**

Run:

```bash
pnpm vitest run src/persistence/repositories/__tests__/validators.test.ts src/persistence/repositories/__tests__/exercise.repo.test.ts src/persistence/client.test.ts
```

Expected: fails because schema/validator still allow null and migration 7 does not exist.

- [ ] **Step 3: Add migration SQL**

Create `src/persistence/migrations/0007_strict_should_combine_resistance.sql`:

```sql
UPDATE "exercise_defs"
SET "should_combine_resistance" = false
WHERE "should_combine_resistance" IS NULL;

ALTER TABLE "exercise_defs"
ALTER COLUMN "should_combine_resistance" SET NOT NULL;
```

- [ ] **Step 4: Make schema, row validator, and mapper strict**

In `src/persistence/schema.ts`:

```ts
shouldCombineResistance: boolean('should_combine_resistance').notNull(),
```

In `src/persistence/repositories/validators.ts`:

```ts
shouldCombineResistance: z.boolean(),
```

In `src/persistence/repositories/mappers.ts`:

```ts
shouldCombineResistance: row.shouldCombineResistance,
```

- [ ] **Step 5: Sweep for hidden nullable normalization**

Run:

```bash
grep -R "shouldCombineResistance.*??\|should_combine_resistance" -n src
grep -R "?? false\|?? null\|?? undefined" -n src/persistence/repositories src/persistence/schema.ts
```

Expected: no `shouldCombineResistance ?? false` remains. Keep legitimate optional normalization like `description ?? undefined` / `description ?? null`.

- [ ] **Step 6: Run focused tests again**

Run:

```bash
pnpm vitest run src/persistence/repositories/__tests__/validators.test.ts src/persistence/repositories/__tests__/exercise.repo.test.ts src/persistence/client.test.ts
```

Expected: PASS.

## Task 4: Program Mapper Missing Reference Errors

**Files:**
- Modify: `src/persistence/repositories/mappers.ts`
- Modify: `src/persistence/repositories/__tests__/program.repo.test.ts`

- [ ] **Step 1: Tighten missing reference tests**

In `src/persistence/repositories/__tests__/program.repo.test.ts`, update the existing missing exercise/progression tests to assert the typed error carries the missing entity. Use this helper near the tests:

```ts
async function expectEntityNotFound(
  promise: Promise<unknown>,
  entity: string,
  id: string,
) {
  await expect(promise).rejects.toMatchObject({ entity, id })
}
```

Then replace the two assertions:

```ts
await expectEntityNotFound(getProgramDef(db, program.id as string), 'exercise', exercise.id as string)
```

```ts
await expectEntityNotFound(getProgramDef(db, program.id as string), 'progression', prog.id as string)
```

- [ ] **Step 2: Run focused program repo test and verify current behavior**

Run:

```bash
pnpm vitest run src/persistence/repositories/__tests__/program.repo.test.ts
```

Expected: the missing progression test should fail today if the mapper silently omits a missing resolved progression after refs are incomplete; the exercise test may already pass from repository-level resolution.

- [ ] **Step 3: Throw typed errors in mapper**

In `src/persistence/repositories/mappers.ts`, add `EntityNotFoundError` to the domain imports:

```ts
  EntityNotFoundError,
```

Replace the generic exercise error:

```ts
const exercise = refs.exercises.get(act.body.exerciseId)
if (!exercise) {
  throw new EntityNotFoundError('exercise', act.body.exerciseId)
}
```

Replace progression resolution with:

```ts
const progression =
  act.body.progressionId !== undefined
    ? refs.progressions.get(act.body.progressionId)
    : undefined
if (act.body.progressionId !== undefined && progression === undefined) {
  throw new EntityNotFoundError('progression', act.body.progressionId)
}
```

- [ ] **Step 4: Run focused test again**

Run:

```bash
pnpm vitest run src/persistence/repositories/__tests__/program.repo.test.ts
```

Expected: PASS.

## Task 5: Small Persistence Type Escapes

**Files:**
- Modify: `src/persistence/repositories/exercise.repo.ts`
- Modify: `src/persistence/repositories/program.repo.ts`

- [ ] **Step 1: Replace boolean filter cast**

In `src/persistence/repositories/exercise.repo.ts`, add:

```ts
function isString(value: string | null): value is string {
  return value !== null
}
```

Replace:

```ts
const equipmentIds = [...new Set(parsed.map(r => r.resistanceEquipmentId).filter(Boolean) as string[])]
```

with:

```ts
const equipmentIds = [...new Set(parsed.map(r => r.resistanceEquipmentId).filter(isString))]
```

- [ ] **Step 2: Remove program id non-null assertion**

In `src/persistence/repositories/program.repo.ts`, replace:

```ts
await tx.delete(programMicrocycles).where(eq(programMicrocycles.programId, program.id!))
```

with:

```ts
await tx.delete(programMicrocycles).where(eq(programMicrocycles.programId, program.id))
```

If TypeScript still treats `program.id` as optional, introduce a local checked value immediately after `programDefToRows(def)`:

```ts
const programId = program.id
```

and use `programId`. Do not use `!` or a cast.

- [ ] **Step 3: Sweep production source for sibling escapes**

Run:

```bash
grep -R "filter(Boolean)" -n src
grep -R "id!" -n src
```

Expected: no production `.filter(Boolean)` cast remains. `document.getElementById('root')!` in `src/main.tsx` is unrelated and may remain unless the implementation chooses to guard it separately.

- [ ] **Step 4: Run focused repo tests and typecheck**

Run:

```bash
pnpm vitest run src/persistence/repositories/__tests__/exercise.repo.test.ts src/persistence/repositories/__tests__/program.repo.test.ts
pnpm typecheck
```

Expected: PASS.

## Task 6: Sort Order App/UI Boundary

**Files:**
- Create: `src/shared/progressionViewState.ts`
- Modify: `src/shared/index.ts`
- Modify: `src/app/index.ts`
- Modify: `src/app/definitions.service.ts`
- Modify: `src/app/__tests__/definitions.service.test.ts`
- Modify: `src/persistence/schema.ts`
- Modify: `src/persistence/repositories/progressionViewState.repo.ts`
- Modify: `src/persistence/repositories/index.ts`
- Modify: `src/persistence/repositories/__tests__/progressionViewState.repo.test.ts`
- Modify: `src/ui/providers/AppServicesProvider.tsx`
- Modify: `src/ui/features/progression/useProgressionSortOrder.ts`

- [ ] **Step 1: Create the app/UI-safe shared contract**

Create `src/shared/progressionViewState.ts`:

```ts
export type SortColumn = 'resistance' | 'sets' | 'reps'
export type SortDirection = 'asc' | 'desc'
export type SortOrder = readonly { column: SortColumn; direction: SortDirection }[]
```

In `src/shared/index.ts` add:

```ts
export * from './progressionViewState'
```

In `src/app/index.ts` add:

```ts
export type { SortColumn, SortDirection, SortOrder } from '../shared'
```

- [ ] **Step 2: Move imports off the persistence repo**

Update these imports:

```ts
// src/app/definitions.service.ts
import type { SortOrder } from '../shared'
```

```ts
// src/app/__tests__/definitions.service.test.ts
import type { SortOrder } from '../../shared'
```

```ts
// src/ui/providers/AppServicesProvider.tsx
import type { SortOrder } from '../../app'
```

```ts
// src/ui/features/progression/useProgressionSortOrder.ts
import type { SortOrder } from '../../../app'
```

Leave repo functions imported from persistence where actual IO occurs.

- [ ] **Step 3: Align persistence type exports**

In `src/persistence/schema.ts`, import the type:

```ts
import type { SortColumn, SortDirection } from '../shared/progressionViewState'
```

Keep:

```ts
export type SortOrderPersisted = readonly { column: SortColumn; direction: SortDirection }[]
```

In `src/persistence/repositories/progressionViewState.repo.ts`, delete local `SortColumn`, `SortDirection`, and `SortOrder` definitions and replace with:

```ts
import type { SortOrder } from '../../shared/progressionViewState'
export type { SortOrder } from '../../shared/progressionViewState'
```

This preserves existing repo test imports while making the source of the public type app-safe.

- [ ] **Step 4: Sweep for UI imports from persistence repo**

Run:

```bash
grep -R "persistence/repositories/progressionViewState.repo\|type SortOrder" -n src
```

Expected: production UI imports `SortOrder` only from `src/app`; persistence repo may re-export for legacy tests, but UI must not import presentation-state contracts from a persistence repository file.

- [ ] **Step 5: Run focused tests/typecheck**

Run:

```bash
pnpm vitest run src/app/__tests__/definitions.service.test.ts src/persistence/repositories/__tests__/progressionViewState.repo.test.ts
pnpm typecheck
```

Expected: PASS.

## Task 7: Progression Delete View-State Cache

**Files:**
- Modify: `src/ui/features/progression/progressionInvalidations.ts`
- Modify: `src/ui/features/progression/useDeleteProgression.ts`
- Modify: `src/ui/features/progression/__tests__/DeleteProgressionModal.test.tsx`

- [ ] **Step 1: Add user-observable regression coverage where possible**

The direct stale cache bug is internal query-cache state. Do not assert TanStack internals in RTL. Add this behavior sentence to the top comment in `DeleteProgressionModal.test.tsx`:

```ts
 * - when user deletes a progression with saved view state, the progression is removed and the cascaded view-state row is gone
```

Add a test that observes DB-backed behavior:

```ts
it('clicking "Delete" removes a progression with saved view state and the cascaded view-state row', async () => {
  const db = await makeTestDb()
  const { service, exercise, progression } = await seedProgression(db)
  const viewState = await import('../../../../persistence/repositories/progressionViewState.repo')
  await viewState.saveSortOrder(db, progression.id as string, [
    { column: 'reps', direction: 'desc' },
  ])
  expect(await viewState.findSortOrder(db, progression.id as string)).not.toBeNull()

  const { user } = await renderWithProviders(
    <DeleteProgressionModal
      progression={progression}
      exerciseId={exercise.id as string}
      onClose={() => {}}
    />,
    { db },
  )

  const dialog = await screen.findByRole('dialog', { name: /delete progression/i })
  await user.click(within(dialog).getByRole('button', { name: /^delete$/i }))

  await expect
    .poll(async () => (await service.listProgressionsByExercise(exercise.id as string)).length)
    .toBe(0)
  await expect.poll(async () => viewState.findSortOrder(db, progression.id as string)).toBeNull()
})
```

- [ ] **Step 2: Run focused UI test**

Run:

```bash
pnpm vitest run src/ui/features/progression/__tests__/DeleteProgressionModal.test.tsx
```

Expected: this DB-observable test may pass before the cache fix because CASCADE already works. That is acceptable; it protects the user-visible behavior. The cache fix itself is verified by typecheck and code review of the invalidation helper.

- [ ] **Step 3: Remove view-state query cache on delete**

In `src/ui/features/progression/progressionInvalidations.ts`:

```ts
export function invalidateProgressionAfterDelete(
  qc: QueryClient,
  exerciseId: string,
  progressionId: string,
) {
  void qc.invalidateQueries({ queryKey: progressionKeys.byExercise(exerciseId) })
  void qc.removeQueries({ queryKey: progressionKeys.viewState(progressionId) })
}
```

In `src/ui/features/progression/useDeleteProgression.ts`:

```ts
onSuccess: (_, id) => {
  invalidateProgressionAfterDelete(queryClient, exerciseId, id)
  options?.onSuccess?.()
},
```

- [ ] **Step 4: Run focused UI test and typecheck**

Run:

```bash
pnpm vitest run src/ui/features/progression/__tests__/DeleteProgressionModal.test.tsx
pnpm typecheck
```

Expected: PASS.

## Task 8: Program Query Key Normalization and Direct Query Removal

**Files:**
- Modify: `src/ui/features/program/programKeys.ts`
- Modify: `src/ui/features/program/programInvalidations.ts`
- Modify: `src/ui/features/program/usePrograms.ts`
- Modify: `src/ui/features/progression/useProgressionsByExercise.ts`
- Modify: `src/ui/features/program/components/ExerciseActivityEditor.tsx`
- Modify: `src/ui/features/program/__tests__/ProgramEditPage.test.tsx`

- [ ] **Step 1: Normalize program list key**

In `src/ui/features/program/programKeys.ts`:

```ts
export const programKeys = {
  all: ['program'] as const,
  lists: () => [...programKeys.all, 'list'] as const,
  list: () => [...programKeys.lists()] as const,
  details: () => [...programKeys.all, 'detail'] as const,
  detail: (id: string) => [...programKeys.details(), id] as const,
}
```

Update `programQueries.list`:

```ts
queryKey: programKeys.list(),
```

In `src/ui/features/program/programInvalidations.ts`:

```ts
void qc.invalidateQueries({ queryKey: programKeys.list() })
```

- [ ] **Step 2: Add nullable/enabled support to progression hook**

In `src/ui/features/progression/useProgressionsByExercise.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { useDefinitions } from '../../providers/AppServicesProvider'
import { progressionQueries } from './progressionKeys'

export function useProgressionsByExercise(
  exerciseId: string | null,
  options?: { enabled?: boolean },
) {
  const service = useDefinitions()
  const enabled = exerciseId !== null && (options?.enabled ?? true)
  return useQuery({
    ...progressionQueries.byExercise(service, exerciseId ?? '__no-exercise__'),
    enabled,
  })
}
```

Existing callers passing `string` continue to work.

- [ ] **Step 3: Refactor `ExerciseActivityEditor` off direct query factories**

In `src/ui/features/program/components/ExerciseActivityEditor.tsx`, remove:

```ts
import { useQuery } from '@tanstack/react-query'
import { useDefinitions } from '../../../providers/AppServicesProvider'
import { exerciseQueries } from '../../exercise/exerciseKeys'
import { progressionQueries } from '../../progression/progressionKeys'
```

Add:

```ts
import { useExerciseList } from '../../exercise/useExerciseList'
import { useProgressionsByExercise } from '../../progression/useProgressionsByExercise'
```

Replace the query setup:

```ts
const { data: exercises = [] } = useExerciseList()
const { data: progressions = [] } = useProgressionsByExercise(
  activity.exerciseId || null,
)
```

- [ ] **Step 4: Sweep sibling program components**

Run:

```bash
grep -R "useQuery(" -n src/ui/features/program
grep -R "exerciseQueries\|progressionQueries" -n src/ui/features/program
grep -R "programKeys\.lists()" -n src/ui/features/program
```

Expected: program UI components do not call `useQuery` directly with feature query factories. Program invalidations use `programKeys.list()`.

- [ ] **Step 5: Run focused UI tests and typecheck**

Run:

```bash
pnpm vitest run src/ui/features/program/__tests__/ProgramEditPage.test.tsx src/ui/features/program/__tests__/ProgramListPage.test.tsx
pnpm typecheck
```

Expected: PASS.

## Task 9: Exercise Form Concrete Typing

**Files:**
- Modify: `src/ui/features/exercise/SaveExerciseModal.tsx`
- Modify: `src/ui/features/exercise/CountingSection.tsx`
- Modify: `src/ui/features/exercise/EquipmentSection.tsx`

- [ ] **Step 1: Export the concrete form type**

In `src/ui/features/exercise/SaveExerciseModal.tsx`, change:

```ts
type FormValues = {
```

to:

```ts
export type SaveExerciseFormValues = {
```

Update references in that file from `FormValues` to `SaveExerciseFormValues`.

- [ ] **Step 2: Type child sections concretely**

In `CountingSection.tsx`:

```ts
import type { UseFormReturnType } from '@mantine/form'
import type { SaveExerciseFormValues } from './SaveExerciseModal'

type Props = {
  form: UseFormReturnType<SaveExerciseFormValues>
}
```

In `EquipmentSection.tsx`:

```ts
import type { UseFormReturnType } from '@mantine/form'
import type { SaveExerciseFormValues } from './SaveExerciseModal'

type Props = {
  form: UseFormReturnType<SaveExerciseFormValues>
  equipmentId: string | null
  equipmentSelectData: { value: string; label: string }[]
  selectedEquipment: EquipmentLike | null
  onEquipmentChange: (id: string | null) => void
}
```

- [ ] **Step 3: Sweep for `any` form typing**

Run:

```bash
grep -R "UseFormReturnType<any>" -n src
```

Expected: no production `UseFormReturnType<any>` remains.

- [ ] **Step 4: Typecheck**

Run:

```bash
pnpm typecheck
```

Expected: PASS.

## Task 10: UI Boundary Helpers and Cast Sweep

**Files:**
- Create: `src/ui/boundaries/domainValues.ts`
- Modify: `src/ui/features/program/ProgramEditPage.tsx`
- Modify: `src/ui/features/program/components/ExerciseActivityEditor.tsx`
- Modify: `src/ui/features/program/usePrograms.ts`
- Modify: `src/ui/features/program/DeleteProgramModal.tsx`
- Modify: `src/ui/features/program/ProgramListPage.tsx`
- Modify: `src/ui/features/progression/saveProgressionState.ts`
- Modify: `src/ui/features/progression/ResistanceSection.tsx`
- Modify: `src/ui/features/progression/SaveProgressionModal.tsx`
- Modify: `src/ui/features/progression/DeleteProgressionModal.tsx`
- Modify tests only if production type changes require it.

- [ ] **Step 1: Create UI-safe boundary helpers**

Create `src/ui/boundaries/domainValues.ts`:

```ts
import type {
  PositiveInt,
  PositiveNumber,
  SlotRole,
  Uuid,
} from '../../domain'

export function idValue(id: Uuid | string): string {
  return id
}

export function numericValue(value: PositiveInt | PositiveNumber | number): number {
  return Number(value)
}

export function optionalString(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function slotRoleFromSelect(value: string | null, fallback: SlotRole): SlotRole {
  return value === 'warmup' || value === 'main' || value === 'cooldown' ? value : fallback
}

export function heavyLightPickFromValue(value: string): '' | 'heavy' | 'light' {
  return value === 'heavy' || value === 'light' ? value : ''
}

export function optionalHeavyLightPick(value: '' | 'heavy' | 'light'): 'heavy' | 'light' | undefined {
  return value === '' ? undefined : value
}
```

- [ ] **Step 2: Remove unsafe program UI casts**

In `src/ui/features/program/ProgramEditPage.tsx`, import:

```ts
import {
  heavyLightPickFromValue,
  idValue,
  optionalHeavyLightPick,
  optionalString,
} from '../../boundaries/domainValues'
```

Use `idValue` for domain ids:

```ts
id: idValue(mc.id),
id: idValue(day.id),
exerciseId: idValue(act.exercise.id),
progressionId: act.progression ? idValue(act.progression.id) : '',
```

Use `optionalString` and `optionalHeavyLightPick`:

```ts
label: optionalString(act.label),
hlPick: optionalHeavyLightPick(act.hlPick),
```

Use `idValue(existing.id)` in update mutation.

In `ExerciseActivityEditor.tsx`, import:

```ts
import { heavyLightPickFromValue, idValue, slotRoleFromSelect } from '../../../boundaries/domainValues'
```

Replace id casts and select casts:

```ts
const exerciseOptions = exercises.map(e => ({ value: idValue(e.id), label: e.name }))
...
...progressions.map(p => ({ value: idValue(p.id), label: p.name })),
...
const selectedProgression = activity.progressionId
  ? progressions.find(p => idValue(p.id) === activity.progressionId)
  : undefined
...
const progression = progressions.find(p => idValue(p.id) === progressionId)
...
onChange={role => onChange({ ...activity, role: slotRoleFromSelect(role, activity.role) })}
...
onChange={hlPick => onChange({ ...activity, hlPick: heavyLightPickFromValue(hlPick) })}
```

- [ ] **Step 3: Remove audited progression UI brand erasure casts**

In `src/ui/features/progression/saveProgressionState.ts` and `ResistanceSection.tsx`, import:

```ts
import { idValue, numericValue } from '../../boundaries/domainValues'
```

Use `idValue(...)` instead of `as string` for ids and `numericValue(...)` instead of `as number` for branded numbers. Example replacements:

```ts
const pieceId = idValue(piece.id)
const qty = numericValue(piece.quantity)
const label = `${numericValue(piece.resistance)}${equipment.unit}${qty > 1 ? ` ×${qty}` : ''}`
```

For optional snapshot piece id:

```ts
...(r.piece.pieceId !== undefined ? { pieceId: idValue(r.piece.pieceId) } : {}),
```

For cells:

```ts
return cellIdFor(configId, numericValue(vs.sets), numericValue(vs.quantifierValue))
```

- [ ] **Step 4: Remove simple program/progression id casts at call sites**

Use `idValue` in:

```ts
src/ui/features/program/usePrograms.ts
src/ui/features/program/DeleteProgramModal.tsx
src/ui/features/program/ProgramListPage.tsx
src/ui/features/progression/SaveProgressionModal.tsx
src/ui/features/progression/DeleteProgressionModal.tsx
src/ui/features/exercise/ProgressionsSection.tsx
```

Do not attempt to rewrite every test-only cast in this task.

- [ ] **Step 5: Sweep remaining production casts and categorize**

Run:

```bash
grep -R " as SlotRole\| as 'heavy'\| as 'light'\| as string\| as number" -n src/ui/features/program src/ui/features/progression src/ui/features/exercise
```

Expected: no audited production offenders remain in program/progression UI. Test-only casts may remain. Any remaining production cast must either be removed or documented in the final report with why it is not a boundary conversion covered by this task.

- [ ] **Step 6: Run focused UI tests and typecheck**

Run:

```bash
pnpm vitest run src/ui/features/program/__tests__/ProgramEditPage.test.tsx src/ui/features/program/__tests__/ProgramListPage.test.tsx src/ui/features/progression/__tests__/SaveProgressionModal.test.tsx src/ui/features/progression/__tests__/DeleteProgressionModal.test.tsx
pnpm typecheck
```

Expected: PASS.

## Task 11: Guidance and Skills Prevention Layer

**Files:**
- Modify: `AGENTS.md`
- Modify: `CLAUDE.md`
- Modify: `.agents/skills/chrisworkoutapp-architecture/SKILL.md`
- Modify: `.agents/skills/chrisworkoutapp-testing/SKILL.md`
- Modify: `.agents/skills/finish-development-work/SKILL.md`

- [ ] **Step 1: Update top-level guidance**

In both `AGENTS.md` and `CLAUDE.md`, add or tighten these rules in the existing matching sections:

```md
### Audit fixes are pattern fixes

When fixing an architecture audit issue, treat the named file as the entry point,
not the whole scope. Search the relevant layer or feature for sibling instances
of the same pattern and update all production siblings in the same turn. The
completion report must name the sibling areas or search terms checked.
```

Under historical snapshots:

```md
Services must not validate progression snapshot `pieceId`s against the
exercise's current equipment pieces. Domain smart constructors validate snapshot
shape and quantities; the service only resolves the owning exercise.
```

Under persistence/Zod:

```md
Zod validators parse shape only. They must not duplicate smart-constructor
invariants such as non-empty progression axes, positive counts, or Heavy/Light
relationships.
```

Under presentation state:

```md
UI-facing presentation-state contracts must come from an app/UI-safe boundary,
not from persistence repository files. Persistence may store and validate the
shape, but UI should not import public types from repository modules.
```

Under UI/type safety:

```md
Production UI casts for branded primitive erasure or Mantine value narrowing
belong inside named boundary helpers or tight type guards. Do not scatter raw
`as string`, `as number`, or union casts through components.
```

Under transaction ownership:

```md
Repositories may own transactions for one aggregate's internal child-row
persistence. App services own transactions for composed use cases spanning
separate concerns. Repository functions that participate in composed writes
accept `DbOrTx`.
```

- [ ] **Step 2: Update architecture skill**

In `.agents/skills/chrisworkoutapp-architecture/SKILL.md`, add the same durable rules to the relevant `persistence/`, `app/`, and `ui/` sections:

```md
Snapshot semantics at service boundaries: progression snapshot `pieceId`s are
lineage metadata, not live references. App services resolve the exercise and
then let `makeProgressionDef` validate the snapshot itself.
```

```md
Transaction ownership: repositories may wrap a single aggregate child-row
replacement; services wrap composed writes across separate concerns. Composable
repo writes accept `DbOrTx`.
```

```md
Presentation-state type boundary: UI contracts for persisted presentation state
are exported from app/UI-safe modules. Repositories store and validate; they do
not become the UI's public type source.
```

```md
Strict persistence reads: row schemas reflect current persisted truth. Do not
hide malformed non-null state with `?? false` style normalization; backfill with
migrations and reject malformed reads.
```

- [ ] **Step 3: Update testing skill**

In `.agents/skills/chrisworkoutapp-testing/SKILL.md`, add explicit regression coverage requirements:

```md
### Architecture audit regressions

- Shape-only validators: tests must prove Zod accepts structurally valid values
  that violate domain invariants, and the relevant smart constructor rejects
  those values.
- Missing resolved references: persistence tests must assert typed
  `EntityNotFoundError` behavior, including entity kind/id where available.
- Cache invalidation: UI tests assert user-observable outcomes through real
  providers; do not assert query key internals.
- Stricter migrations: migration tests cover both fresh schema and upgrade
  from nullable/malformed legacy state.
```

- [ ] **Step 4: Update finish-development-work skill**

In `.agents/skills/finish-development-work/SKILL.md`, add under diff or report audit:

```md
When changing a shared pattern, the final report must name the sibling areas or
search terms checked and state whether any remaining matches were deliberately
left alone.
```

- [ ] **Step 5: Verify docs contain the prevention rules**

Run:

```bash
grep -R "snapshot.*pieceId\|shape only\|presentation-state type boundary\|Transaction ownership\|sibling areas" -n AGENTS.md CLAUDE.md .agents/skills
```

Expected: each prevention rule appears in top-level guidance or the relevant skill file.

## Task 12: Final Verification and Completion Audit

**Files:**
- No new source edits unless verification exposes gaps.

- [ ] **Step 1: Run all focused checks**

Run:

```bash
pnpm vitest run src/app/__tests__/definitions.service.test.ts
pnpm vitest run src/persistence/repositories/__tests__/validators.test.ts
pnpm vitest run src/persistence/repositories/__tests__/exercise.repo.test.ts
pnpm vitest run src/persistence/repositories/__tests__/program.repo.test.ts
pnpm vitest run src/persistence/repositories/__tests__/progressionViewState.repo.test.ts
pnpm vitest run src/persistence/client.test.ts
pnpm vitest run src/ui/features/progression/__tests__/DeleteProgressionModal.test.tsx
pnpm vitest run src/ui/features/progression/__tests__/SaveProgressionModal.test.tsx
pnpm vitest run src/ui/features/program/__tests__/ProgramEditPage.test.tsx
pnpm vitest run src/ui/features/program/__tests__/ProgramListPage.test.tsx
```

Expected: all PASS.

- [ ] **Step 2: Run type and whitespace checks**

Run:

```bash
pnpm typecheck
git diff --check
```

Expected: both PASS.

- [ ] **Step 3: Run full suite and build because blast radius is broad**

Run:

```bash
pnpm test
pnpm build
```

Expected: both PASS. If either fails from unrelated pre-existing state, capture the failure text and affected command.

- [ ] **Step 4: Inspect diff and status**

Run:

```bash
git status --short
git diff --stat
git diff --check
git diff
```

Expected: diff only covers audit fixes, tests, migration, and guidance. No generated junk, no unrelated formatting churn, no staged files unless user explicitly asked.

- [ ] **Step 5: Report sibling sweeps and residual risk**

Final implementation report must include:

- Snapshot validation sweep terms checked.
- Zod `.min(1)` / shape-only validator sweep terms checked.
- Nullable `shouldCombineResistance` normalization sweep terms checked.
- `filter(Boolean)` and `id!` sweep terms checked.
- Program direct-query and query-key sweep terms checked.
- Sort-order persistence import sweep terms checked.
- UI cast sweep terms checked and any remaining production casts deliberately left.
- Verification commands run and outcomes.
- Any skipped checks or residual risk.

## Self-Review Notes

- Spec coverage: all 13 audit issues map to tasks above.
- Non-goals preserved: no domain sort-order type, no repository interfaces, no DTO layer, no generic product behavior.
- TDD flow included for behavior-changing tasks; some cache internals are verified by code review plus user-observable DB/UI tests because project testing rules prohibit asserting TanStack Query internals.
- Commit steps intentionally omitted because project guidance says to wait for explicit git instructions.
