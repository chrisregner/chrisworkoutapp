# Rest Ranges Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace scalar and per-step rest authoring with reusable rest ranges, progression-wide rest configuration, Heavy/Light shared rest with optional side overrides, defensive data migration, and range-aware authoring UI.

**Architecture:** Add `RestRange` as a pure domain primitive and reuse its smart constructor from progression and program aggregates. Persist ranges directly inside the existing progression and program JSONB bodies, with migration `0006` rewriting legacy scalars and rejecting conflicting legacy per-step progression rests. Keep authoring orchestration in existing services and expose one reusable `RestRangeEditor` to both progression and program UI.

**Tech Stack:** TypeScript, React, Mantine, Vitest, fast-check, Drizzle ORM, PGLite, Zod

---

## Worktree Boundary

The worktree already contains user-owned changes. Do not revert, stage, or include them in rest-range implementation commits:

```text
M  TODO.md
M  docs/prompts/01-progression-rest-timers.md
M  docs/prompts/02-program-authoring-refinement.md
M  docs/prompts/03-goal-2-documentation-reconciliation.md
M  package.json
M  pnpm-lock.yaml
D  specs/program-definition.md
?? .superpowers/
?? docs/specs/program-definition.md
?? docs/superpowers/plans/2026-06-01-live-pglite-dev-bridge.md
?? scripts/
```

`docs/specs/program-definition.md` is the uncommitted relocation and reconciliation of tracked `specs/program-definition.md`. It already replaces scalar rest language with `RestRange`, progression-wide Linear rest, Heavy/Light shared rest with optional overrides, positional rest ranges, and freestyle fallback ranges. Preserve it as user-owned work. Do not sweep the deleted old path or new relocated path into implementation commits.

## File Structure

**Create**

- `src/domain/rest/restRange.ts` - reusable `RestRange` type, input type, smart constructor, and Heavy/Light fallback resolver.
- `src/domain/rest/index.ts` - exports the rest primitive.
- `src/domain/rest/__tests__/restRange.test.ts` - primitive example and property tests.
- `src/persistence/migrations/0006_rest_ranges.sql` - scalar-to-fixed-range JSONB rewrite and conflicting legacy progression-rest guard.
- `src/ui/components/RestRangeEditor.tsx` - reusable controlled editor for min/default/max and fixed-rest shorthand.
- `src/ui/components/__tests__/RestRangeEditor.test.tsx` - editor behavior tests.

**Modify**

- `src/domain/index.ts` - export `rest`.
- `src/domain/progression/progression.ts` - remove `VolumeSet.restBetweenSets`; add progression-wide Linear and Heavy/Light rest.
- `src/domain/progression/__tests__/progression.test.ts` - replace legacy per-step tests with progression-wide range tests.
- `src/domain/program/program.ts` - use `RestRange` for positional rest and freestyle fallback.
- `src/domain/program/__tests__/program.test.ts` - update positional/fallback/inversion/round-trip tests.
- `src/persistence/schema.ts` - persisted `RestRange`, progression body rest, and program body range shapes.
- `src/persistence/repositories/validators.ts` - shape-only range schemas.
- `src/persistence/repositories/mappers.ts` - map ranges in both directions.
- `src/persistence/repositories/__tests__/validators.test.ts` - malformed shape rejection and domain-invalid shape acceptance.
- `src/persistence/repositories/__tests__/progression.repo.test.ts` - progression rest round trips.
- `src/persistence/repositories/__tests__/program.repo.test.ts` - positional and freestyle rest round trips.
- `src/persistence/client.test.ts` - migration rewrite, conflict failure, version count.
- `src/ui/features/progression/saveProgressionState.ts` - progression rest form state and body conversion.
- `src/ui/features/progression/useSaveProgressionForm.ts` - expose progression rest state and validity.
- `src/ui/features/progression/SaveProgressionModal.tsx` - optional Linear rest and Heavy/Light shared/override flow.
- `src/ui/features/progression/__tests__/SaveProgressionModal.test.tsx` - add/remove/edit/copy/persist progression rest behaviors.
- `src/ui/features/program/programFormTypes.ts` - range form shapes and positional `60 / 60 / 60` default.
- `src/ui/features/program/ProgramEditPage.tsx` - map, validate, and submit range form values.
- `src/ui/features/program/components/ActivityEditor.tsx` - positional and freestyle range editors.
- `src/ui/features/program/__tests__/ProgramEditPage.test.tsx` - program rest authoring behaviors.

## Task 1: Add The Reusable Domain Primitive

**Files:**
- Create: `src/domain/rest/restRange.ts`
- Create: `src/domain/rest/index.ts`
- Create: `src/domain/rest/__tests__/restRange.test.ts`
- Modify: `src/domain/index.ts`

- [ ] **Step 1: Write failing primitive tests**

```ts
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { InvariantViolationError } from '../../primitives'
import { makeRestRange } from '../restRange'

describe('makeRestRange', () => {
  it('accepts a fixed range', () => {
    expect(makeRestRange({ minSeconds: 90, defaultSeconds: 90, maxSeconds: 90 }))
      .toEqual({ minSeconds: 90, defaultSeconds: 90, maxSeconds: 90 })
  })

  it.each(['minSeconds', 'defaultSeconds', 'maxSeconds'] as const)(
    'rejects non-positive %s',
    field => {
      expect(() => makeRestRange({ minSeconds: 30, defaultSeconds: 60, maxSeconds: 90, [field]: 0 }))
        .toThrow(InvariantViolationError)
    },
  )

  it('rejects minSeconds greater than defaultSeconds', () => {
    expect(() => makeRestRange({ minSeconds: 61, defaultSeconds: 60, maxSeconds: 90 }, 'restBetweenSets'))
      .toThrow(/restBetweenSets\.minSeconds/)
  })

  it('rejects defaultSeconds greater than maxSeconds', () => {
    expect(() => makeRestRange({ minSeconds: 30, defaultSeconds: 91, maxSeconds: 90 }, 'restBetweenSets'))
      .toThrow(/restBetweenSets\.defaultSeconds/)
  })

  it('property: every ordered positive triple builds', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 600 }),
      fc.integer({ min: 1, max: 600 }),
      fc.integer({ min: 1, max: 600 }),
      (a, b, c) => {
        const [minSeconds, defaultSeconds, maxSeconds] = [a, b, c].sort((x, y) => x - y)
        expect(makeRestRange({ minSeconds, defaultSeconds, maxSeconds }))
          .toEqual({ minSeconds, defaultSeconds, maxSeconds })
      },
    ))
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run src/domain/rest/__tests__/restRange.test.ts`

Expected: FAIL because `../restRange` does not exist.

- [ ] **Step 3: Implement the primitive and export it**

```ts
// src/domain/rest/restRange.ts
import { InvariantViolationError, type PositiveInt, positiveInt } from '../primitives'

export type RestRange = {
  readonly minSeconds: PositiveInt
  readonly defaultSeconds: PositiveInt
  readonly maxSeconds: PositiveInt
}

export type RestRangeInput = {
  minSeconds: number
  defaultSeconds: number
  maxSeconds: number
}

export function makeRestRange(input: RestRangeInput, path = 'restRange'): RestRange {
  const minSeconds = positiveInt(input.minSeconds)
  const defaultSeconds = positiveInt(input.defaultSeconds)
  const maxSeconds = positiveInt(input.maxSeconds)
  if (minSeconds > defaultSeconds) {
    throw new InvariantViolationError(`${path}.minSeconds`, 'must be <= defaultSeconds')
  }
  if (defaultSeconds > maxSeconds) {
    throw new InvariantViolationError(`${path}.defaultSeconds`, 'must be <= maxSeconds')
  }
  return { minSeconds, defaultSeconds, maxSeconds }
}
```

```ts
// src/domain/rest/index.ts
export * from './restRange'
```

```ts
// src/domain/index.ts
export * from './rest'
```

- [ ] **Step 4: Run the primitive tests**

Run: `pnpm vitest run src/domain/rest/__tests__/restRange.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit only the primitive files**

```bash
git add src/domain/rest src/domain/index.ts
git commit -m "feat: add rest range primitive"
```

## Task 2: Move Progression Rest To The Progression Body

**Files:**
- Modify: `src/domain/rest/restRange.ts`
- Modify: `src/domain/rest/__tests__/restRange.test.ts`
- Modify: `src/domain/progression/progression.ts`
- Modify: `src/domain/progression/__tests__/progression.test.ts`

- [ ] **Step 1: Replace legacy progression rest tests with failing body-level tests**

Delete the `makeProgressionDef heavyLight rest symmetry` and `VolumeSet restBetweenSets` suites. Add:

```ts
describe('progression-wide restBetweenSets', () => {
  const fixed = { minSeconds: 90, defaultSeconds: 90, maxSeconds: 90 }

  it('stores linear rest on the body, not a VolumeSet', () => {
    const ex = buildExercise(null)
    const prog = makeProgressionDef({
      id: u(3), name: 'P', exercise: ex,
      body: {
        kind: 'linear',
        restBetweenSets: fixed,
        volumeSets: [{ sets: 3, quantifierValue: 5, resistanceSource: [] }],
        plannedSets: [3], plannedReps: [5],
      },
    })
    expect(prog.body.restBetweenSets).toEqual(fixed)
    expect(prog.body.volumeSets[0]).not.toHaveProperty('restBetweenSets')
  })

  it('accepts Heavy/Light shared rest with one side override', () => {
    const prog = buildPair({
      shared: fixed,
      heavy: { minSeconds: 120, defaultSeconds: 150, maxSeconds: 180 },
    })
    expect(prog.body.kind).toBe('heavyLight')
    if (prog.body.kind === 'heavyLight') {
      expect(resolveHeavyLightRest(prog.body.restBetweenSets, 'heavy')).toEqual({
        minSeconds: 120, defaultSeconds: 150, maxSeconds: 180,
      })
      expect(resolveHeavyLightRest(prog.body.restBetweenSets, 'light')).toEqual(fixed)
    }
  })

  it('rejects an invalid Heavy override through the shared constructor', () => {
    expect(() => buildPair({
      shared: fixed,
      heavy: { minSeconds: 181, defaultSeconds: 180, maxSeconds: 240 },
    })).toThrow(/restBetweenSets\.heavy\.minSeconds/)
  })
})
```

Use a local `buildPair(restBetweenSets?)` fixture that creates the existing valid Heavy/Light pair and assigns `body.restBetweenSets`.

- [ ] **Step 2: Run progression domain tests to verify failure**

Run: `pnpm vitest run src/domain/progression/__tests__/progression.test.ts`

Expected: FAIL because progression body inputs do not accept `restBetweenSets` and `resolveHeavyLightRest` is missing.

- [ ] **Step 3: Implement body-level progression rest**

Add to `src/domain/rest/restRange.ts`:

```ts
export type HeavyLightRest = {
  readonly shared: RestRange
  readonly heavy?: RestRange
  readonly light?: RestRange
}

export type HeavyLightRestInput = {
  shared: RestRangeInput
  heavy?: RestRangeInput
  light?: RestRangeInput
}

export function makeHeavyLightRest(input: HeavyLightRestInput, path = 'restBetweenSets'): HeavyLightRest {
  return {
    shared: makeRestRange(input.shared, `${path}.shared`),
    ...(input.heavy !== undefined ? { heavy: makeRestRange(input.heavy, `${path}.heavy`) } : {}),
    ...(input.light !== undefined ? { light: makeRestRange(input.light, `${path}.light`) } : {}),
  }
}

export function resolveHeavyLightRest(
  rest: HeavyLightRest | undefined,
  side: 'heavy' | 'light',
): RestRange | undefined {
  return rest?.[side] ?? rest?.shared
}
```

In `src/domain/progression/progression.ts`:

```ts
import {
  makeHeavyLightRest,
  makeRestRange,
  type HeavyLightRest,
  type HeavyLightRestInput,
  type RestRange,
  type RestRangeInput,
} from '../rest'
```

Remove `restBetweenSets` from `VolumeSet`, `VolumeSetInput`, and `makeVolumeSet`. Add body ownership:

```ts
| {
    kind: 'linear'
    restBetweenSets?: RestRange
    volumeSets: readonly VolumeSet[]
    plannedSets: readonly PositiveInt[]
    plannedReps: readonly PositiveInt[]
  }
| {
    kind: 'heavyLight'
    restBetweenSets?: HeavyLightRest
    volumeSets: readonly { heavy: VolumeSet; light: VolumeSet }[]
    plannedSets: readonly PositiveInt[]
    plannedReps: readonly PositiveInt[]
  }
```

Mirror those optional properties in `ProgressionBodyInput` with `RestRangeInput` and `HeavyLightRestInput`. When building each body, spread:

```ts
...(input.body.restBetweenSets !== undefined
  ? { restBetweenSets: makeRestRange(input.body.restBetweenSets, 'restBetweenSets') }
  : {}),
```

For Heavy/Light use:

```ts
...(input.body.restBetweenSets !== undefined
  ? { restBetweenSets: makeHeavyLightRest(input.body.restBetweenSets, 'restBetweenSets') }
  : {}),
```

Delete the old pair-level Heavy/Light symmetry check.

- [ ] **Step 4: Run progression and rest tests**

Run: `pnpm vitest run src/domain/rest src/domain/progression`

Expected: PASS.

- [ ] **Step 5: Commit the progression domain change**

```bash
git add src/domain/rest src/domain/progression
git commit -m "feat: move progression rest to body"
```

## Task 3: Apply Rest Ranges To Program Activities

**Files:**
- Modify: `src/domain/program/program.ts`
- Modify: `src/domain/program/__tests__/program.test.ts`
- Modify: `src/app/program-authoring.service.ts`
- Modify: `src/app/__tests__/program-authoring.service.test.ts`

- [ ] **Step 1: Update program tests first**

Replace positional rest fixtures:

```ts
{ kind: 'rest', range: { minSeconds: 30, defaultSeconds: 60, maxSeconds: 90 }, label: 'rest' }
```

Replace freestyle fallback fixtures:

```ts
fallback: {
  sets: 2,
  quantifierValue: 10,
  restBetweenSets: { minSeconds: 45, defaultSeconds: 60, maxSeconds: 90 },
}
```

Add focused assertions:

```ts
it('rejects positional rest when minSeconds exceeds defaultSeconds', () => {
  expect(() => makeProgramDef(dayProgram([
    { kind: 'rest', range: { minSeconds: 61, defaultSeconds: 60, maxSeconds: 90 } },
    fallbackSlot(ex),
  ]))).toThrow(/activities\[0\]\.range\.minSeconds/)
})

it('rejects freestyle rest when defaultSeconds exceeds maxSeconds', () => {
  expect(() => makeProgramDef(dayProgram([{
    kind: 'exercise',
    exercise: ex,
    fallback: {
      sets: 3, quantifierValue: 5,
      restBetweenSets: { minSeconds: 30, defaultSeconds: 91, maxSeconds: 90 },
    },
  }]))).toThrow(/fallback\.restBetweenSets\.defaultSeconds/)
})
```

- [ ] **Step 2: Run program domain tests to verify failure**

Run: `pnpm vitest run src/domain/program/__tests__/program.test.ts`

Expected: FAIL because program inputs still use scalar rest.

- [ ] **Step 3: Update program domain and service input types**

In `src/domain/program/program.ts`, import `makeRestRange`, `RestRange`, and `RestRangeInput`. Replace:

```ts
readonly durationSeconds: PositiveInt
```

with:

```ts
readonly range: RestRange
```

Replace positional input with:

```ts
export type RestPeriodInput = {
  kind: 'rest'
  range: RestRangeInput
  label?: string
}
```

Replace freestyle domain and input `restBetweenSets` scalar types with `RestRange` and `RestRangeInput`. In `buildActivity`, call:

```ts
range: makeRestRange(input.range, `${path}.range`)
```

and for fallback:

```ts
const restBetweenSets = fb.restBetweenSets !== undefined
  ? makeRestRange(fb.restBetweenSets, `${path}.fallback.restBetweenSets`)
  : undefined
```

In `src/app/program-authoring.service.ts`, change service input shapes to:

```ts
export type RestPeriodServiceInput = {
  kind: 'rest'
  range: RestRangeInput
  label?: string
}

fallback?: {
  sets: number
  quantifierValue: number
  restBetweenSets?: RestRangeInput
}
```

- [ ] **Step 4: Run domain and app tests**

Run: `pnpm vitest run src/domain/program src/app/__tests__/program-authoring.service.test.ts`

Expected: PASS after updating existing app fixtures to range objects where rest is present.

- [ ] **Step 5: Commit the program domain and service change**

```bash
git add src/domain/program src/app/program-authoring.service.ts src/app/__tests__/program-authoring.service.test.ts
git commit -m "feat: use rest ranges in programs"
```

## Task 4: Persist Rest Ranges And Re-Validate JSONB

**Files:**
- Modify: `src/persistence/schema.ts`
- Modify: `src/persistence/repositories/validators.ts`
- Modify: `src/persistence/repositories/mappers.ts`
- Modify: `src/persistence/repositories/__tests__/validators.test.ts`
- Modify: `src/persistence/repositories/__tests__/progression.repo.test.ts`
- Modify: `src/persistence/repositories/__tests__/program.repo.test.ts`

- [ ] **Step 1: Add failing persistence tests**

Add progression repo cases for Linear, Heavy/Light shared-only, one override, and two overrides:

```ts
restBetweenSets: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 }
```

```ts
restBetweenSets: {
  shared: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 },
  heavy: { minSeconds: 120, defaultSeconds: 150, maxSeconds: 180 },
}
```

Update program repo cases to assert:

```ts
expect(rest.range).toEqual({ minSeconds: 30, defaultSeconds: 60, maxSeconds: 90 })
expect(slot.fallback!.restBetweenSets).toEqual({ minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 })
```

Add validator contract cases:

```ts
expect(restRangeSchema.safeParse({ minSeconds: 30, defaultSeconds: 60 }).success).toBe(false)
expect(restRangeSchema.safeParse({ minSeconds: 90, defaultSeconds: 60, maxSeconds: 30 }).success).toBe(true)
```

- [ ] **Step 2: Run persistence tests to verify failure**

Run: `pnpm vitest run src/persistence/repositories/__tests__/validators.test.ts src/persistence/repositories/__tests__/progression.repo.test.ts src/persistence/repositories/__tests__/program.repo.test.ts`

Expected: FAIL because persisted shapes and mappers still omit or scalarize rest.

- [ ] **Step 3: Update persisted types and shape-only validators**

In `src/persistence/schema.ts`:

```ts
export type RestRangePersisted = {
  minSeconds: number
  defaultSeconds: number
  maxSeconds: number
}

export type HeavyLightRestPersisted = {
  shared: RestRangePersisted
  heavy?: RestRangePersisted
  light?: RestRangePersisted
}
```

Add optional `restBetweenSets` to progression bodies, remove it from `VolumeSetPersisted`, and replace program positional/fallback scalar shapes with ranges.

In `src/persistence/repositories/validators.ts`:

```ts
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
```

Add optional Linear `restBetweenSets: restRangeSchema.optional()`, optional Heavy/Light `restBetweenSets: heavyLightRestSchema.optional()`, positional `range: restRangeSchema`, and fallback `restBetweenSets: restRangeSchema.optional()`.

- [ ] **Step 4: Update mappers**

Add helpers in `src/persistence/repositories/mappers.ts`:

```ts
function restRangeToPersisted(range: RestRange): RestRangePersisted {
  return {
    minSeconds: unbrandNumber(range.minSeconds),
    defaultSeconds: unbrandNumber(range.defaultSeconds),
    maxSeconds: unbrandNumber(range.maxSeconds),
  }
}
```

Spread progression body rest in `progressionDefToRow`. For Heavy/Light:

```ts
...(def.body.restBetweenSets !== undefined
  ? {
      restBetweenSets: {
        shared: restRangeToPersisted(def.body.restBetweenSets.shared),
        ...(def.body.restBetweenSets.heavy !== undefined
          ? { heavy: restRangeToPersisted(def.body.restBetweenSets.heavy) }
          : {}),
        ...(def.body.restBetweenSets.light !== undefined
          ? { light: restRangeToPersisted(def.body.restBetweenSets.light) }
          : {}),
      },
    }
  : {}),
```

Map positional program rest with `range: restRangeToPersisted(act.range)` and freestyle fallback rest with the same helper. Reads flow through the shape-only Zod schemas and domain constructors.

- [ ] **Step 5: Run persistence tests**

Run: `pnpm vitest run src/persistence/repositories`

Expected: PASS.

- [ ] **Step 6: Commit persistence contracts and mappers**

```bash
git add src/persistence/schema.ts src/persistence/repositories
git commit -m "feat: persist authored rest ranges"
```

## Task 5: Migrate Legacy Scalar Rest Defensively

**Files:**
- Create: `src/persistence/migrations/0006_rest_ranges.sql`
- Modify: `src/persistence/client.test.ts`

- [ ] **Step 1: Add failing migration tests**

Extend version expectations from `0..5` to `0..6`. Add a migration fixture that starts from `CREATE_PREEXISTING`, manually stamps versions `0..5`, inserts JSONB rows, then runs `runMigrations`.

Assert positional and freestyle rewrite:

```ts
expect(body).toEqual({
  kind: 'exercise',
  exerciseId,
  fallback: {
    sets: 3,
    quantifierValue: 8,
    restBetweenSets: { minSeconds: 90, defaultSeconds: 90, maxSeconds: 90 },
  },
})
```

Assert progression rewrite:

```ts
expect(body).toMatchObject({
  kind: 'linear',
  restBetweenSets: { minSeconds: 90, defaultSeconds: 90, maxSeconds: 90 },
  volumeSets: [{ sets: 3, quantifierValue: 5, resistanceSource: [] }],
})
expect(body.volumeSets[0]).not.toHaveProperty('restBetweenSets')
```

Add Heavy/Light agreement and conflict cases:

```ts
await expect(runMigrations(db)).rejects.toThrow(
  /legacy step-level rests disagree for progression 00000000-0000-4000-8000-000000000003/,
)
```

- [ ] **Step 2: Run migration tests to verify failure**

Run: `pnpm vitest run src/persistence/client.test.ts`

Expected: FAIL because migration version `6` and rewrites do not exist.

- [ ] **Step 3: Add migration `0006_rest_ranges.sql`**

Use this SQL:

```sql
-- Positional rests: durationSeconds -> fixed range.
UPDATE program_activity
SET body = (body - 'durationSeconds') ||
  jsonb_build_object(
    'range',
    jsonb_build_object(
      'minSeconds', body->'durationSeconds',
      'defaultSeconds', body->'durationSeconds',
      'maxSeconds', body->'durationSeconds'
    )
  )
WHERE kind = 'rest' AND body ? 'durationSeconds';

-- Freestyle fallback rests: scalar -> fixed range.
UPDATE program_activity
SET body = jsonb_set(
  body,
  '{fallback,restBetweenSets}',
  jsonb_build_object(
    'minSeconds', body#>'{fallback,restBetweenSets}',
    'defaultSeconds', body#>'{fallback,restBetweenSets}',
    'maxSeconds', body#>'{fallback,restBetweenSets}'
  )
)
WHERE kind = 'exercise'
  AND jsonb_typeof(body#>'{fallback,restBetweenSets}') = 'number';

-- Progression rests: collapse agreeing legacy per-step scalars into one body
-- range, remove every step scalar, and reject conflicts transactionally.
DO $$
DECLARE
  rec RECORD;
  rest_values INTEGER[];
  fixed_range JSONB;
  rewritten_sets JSONB;
  rewritten_body JSONB;
BEGIN
  FOR rec IN SELECT id, body FROM progression_defs LOOP
    IF rec.body->>'kind' = 'linear' THEN
      SELECT array_agg(DISTINCT (value #>> '{}')::INTEGER)
      INTO rest_values
      FROM jsonb_array_elements(rec.body->'volumeSets') AS step
      CROSS JOIN LATERAL (VALUES (step->'restBetweenSets')) AS rests(value)
      WHERE jsonb_typeof(value) = 'number';

      SELECT jsonb_agg(step - 'restBetweenSets')
      INTO rewritten_sets
      FROM jsonb_array_elements(rec.body->'volumeSets') AS step;
    ELSE
      SELECT array_agg(DISTINCT (value #>> '{}')::INTEGER)
      INTO rest_values
      FROM jsonb_array_elements(rec.body->'volumeSets') AS pair
      CROSS JOIN LATERAL (VALUES
        (pair#>'{heavy,restBetweenSets}'),
        (pair#>'{light,restBetweenSets}')
      ) AS rests(value)
      WHERE jsonb_typeof(value) = 'number';

      SELECT jsonb_agg(
        jsonb_build_object(
          'heavy', pair->'heavy' - 'restBetweenSets',
          'light', pair->'light' - 'restBetweenSets'
        )
      )
      INTO rewritten_sets
      FROM jsonb_array_elements(rec.body->'volumeSets') AS pair;
    END IF;

    IF COALESCE(array_length(rest_values, 1), 0) > 1 THEN
      RAISE EXCEPTION 'legacy step-level rests disagree for progression %', rec.id;
    END IF;

    rewritten_body := jsonb_set(rec.body - 'restBetweenSets', '{volumeSets}', rewritten_sets);
    IF COALESCE(array_length(rest_values, 1), 0) = 1 THEN
      fixed_range := jsonb_build_object(
        'minSeconds', rest_values[1],
        'defaultSeconds', rest_values[1],
        'maxSeconds', rest_values[1]
      );
      IF rec.body->>'kind' = 'linear' THEN
        rewritten_body := rewritten_body || jsonb_build_object('restBetweenSets', fixed_range);
      ELSE
        rewritten_body := rewritten_body || jsonb_build_object(
          'restBetweenSets',
          jsonb_build_object('shared', fixed_range)
        );
      END IF;
    END IF;

    UPDATE progression_defs SET body = rewritten_body WHERE id = rec.id;
    rest_values := NULL;
  END LOOP;
END $$;
```

- [ ] **Step 4: Run migration tests**

Run: `pnpm vitest run src/persistence/client.test.ts`

Expected: PASS, including fresh DB, idempotence, scalar rewrites, Heavy/Light agreement, and conflict rejection.

- [ ] **Step 5: Commit the migration**

```bash
git add src/persistence/migrations/0006_rest_ranges.sql src/persistence/client.test.ts
git commit -m "feat: migrate legacy rest scalars"
```

## Task 6: Build The Reusable Rest Range Editor

**Files:**
- Create: `src/ui/components/RestRangeEditor.tsx`
- Create: `src/ui/components/__tests__/RestRangeEditor.test.tsx`

- [ ] **Step 1: Write failing component tests**

```tsx
function Harness() {
  const [value, setValue] = useState({ minSeconds: '', defaultSeconds: '', maxSeconds: '' })
  return <RestRangeEditor value={value} onChange={setValue} />
}

it('edits min, default, and max', async () => {
  const user = userEvent.setup()
  render(<MantineProvider env="test"><Harness /></MantineProvider>)
  await user.type(screen.getByLabelText('Min'), '30')
  await user.type(screen.getByLabelText('Default'), '60')
  await user.type(screen.getByLabelText('Max'), '90')
  expect(screen.getByLabelText('Default')).toHaveValue('60')
})

it('sets min and max from the current default', async () => {
  const user = userEvent.setup()
  render(<MantineProvider env="test"><Harness /></MantineProvider>)
  await user.type(screen.getByLabelText('Default'), '75')
  await user.click(screen.getByRole('button', { name: /set all from default/i }))
  expect(screen.getByLabelText('Min')).toHaveValue('75')
  expect(screen.getByLabelText('Max')).toHaveValue('75')
})

it('shows inline order errors', async () => {
  const user = userEvent.setup()
  render(<MantineProvider env="test"><Harness /></MantineProvider>)
  await user.type(screen.getByLabelText('Min'), '90')
  await user.type(screen.getByLabelText('Default'), '60')
  expect(screen.getByText(/min must be less than or equal to default/i)).toBeInTheDocument()
})
```

- [ ] **Step 2: Run editor tests to verify failure**

Run: `pnpm vitest run src/ui/components/__tests__/RestRangeEditor.test.tsx`

Expected: FAIL because `RestRangeEditor` does not exist.

- [ ] **Step 3: Implement the controlled editor**

```tsx
export type RestRangeFormValue = {
  minSeconds: string
  defaultSeconds: string
  maxSeconds: string
}

export function restRangeFormError(value: RestRangeFormValue): string | undefined {
  const min = Number(value.minSeconds)
  const fallback = Number(value.defaultSeconds)
  const max = Number(value.maxSeconds)
  if (!Number.isInteger(min) || min <= 0) return 'Min must be a positive integer'
  if (!Number.isInteger(fallback) || fallback <= 0) return 'Default must be a positive integer'
  if (!Number.isInteger(max) || max <= 0) return 'Max must be a positive integer'
  if (min > fallback) return 'Min must be less than or equal to default'
  if (fallback > max) return 'Default must be less than or equal to max'
  return undefined
}
```

Render three `NumberInput`s labeled `Min`, `Default`, and `Max`, plus a `Button` labeled `Set all from default`. Set `min={1}`, `step={1}`, and surface `restRangeFormError(value)` inline. `Set all` copies the current `defaultSeconds` string into `minSeconds` and `maxSeconds`:

```tsx
const error = restRangeFormError(value)
return (
  <Stack gap="xs">
    <Group grow>
      {(['minSeconds', 'defaultSeconds', 'maxSeconds'] as const).map(field => (
        <NumberInput
          key={field}
          label={field === 'minSeconds' ? 'Min' : field === 'defaultSeconds' ? 'Default' : 'Max'}
          min={1}
          step={1}
          value={value[field]}
          onChange={next => onChange({ ...value, [field]: String(next ?? '') })}
        />
      ))}
    </Group>
    {error && <Text c="red" size="xs">{error}</Text>}
    <Button
      variant="subtle"
      onClick={() => onChange({
        minSeconds: value.defaultSeconds,
        defaultSeconds: value.defaultSeconds,
        maxSeconds: value.defaultSeconds,
      })}
    >
      Set all from default
    </Button>
  </Stack>
)
```

- [ ] **Step 4: Run editor tests**

Run: `pnpm vitest run src/ui/components/__tests__/RestRangeEditor.test.tsx`

Expected: PASS.

- [ ] **Step 5: Commit the editor**

```bash
git add src/ui/components
git commit -m "feat: add rest range editor"
```

## Task 7: Wire Progression Rest Authoring

**Files:**
- Modify: `src/ui/features/progression/saveProgressionState.ts`
- Modify: `src/ui/features/progression/useSaveProgressionForm.ts`
- Modify: `src/ui/features/progression/SaveProgressionModal.tsx`
- Modify: `src/ui/features/progression/__tests__/SaveProgressionModal.test.tsx`

- [ ] **Step 1: Add failing RTL behaviors**

Extend the behavior inventory and add tests for:

```text
- adding optional Linear rest reveals empty Min / Default / Max inputs
- removing optional Linear rest hides the editor and persists no body rest
- Set all from default copies one value into Min and Max
- invalid ordering disables Save and shows the inline error
- saved Linear rest reopens with persisted range values
- Heavy/Light shared rest can add/remove Heavy and Light overrides
- a new side override copies the current shared range
- saved Heavy/Light shared and override ranges reopen with persisted values
```

Use accessible labels that include scope, for example `Shared rest Min`, `Heavy override Default`, and `Light override Max`, so the modal remains queryable when multiple editors are visible.

- [ ] **Step 2: Run progression modal tests to verify failure**

Run: `pnpm vitest run src/ui/features/progression/__tests__/SaveProgressionModal.test.tsx`

Expected: FAIL because progression rest controls do not exist.

- [ ] **Step 3: Extend progression form state**

In `saveProgressionState.ts`, add:

```ts
export const EMPTY_REST_RANGE = { minSeconds: '', defaultSeconds: '', maxSeconds: '' }

export type OptionalRestRangeForm = RestRangeFormValue | null

export type HeavyLightRestForm = {
  shared: RestRangeFormValue
  heavy: OptionalRestRangeForm
  light: OptionalRestRangeForm
} | null
```

Store Linear and Heavy/Light rest fields in `InitialFormState`. Map persisted branded ranges to strings. In `useSaveProgressionForm.ts`, add setters, include range validity in `canSave`, and emit numeric range objects from `buildBody()`.

- [ ] **Step 4: Render progression controls**

In `SaveProgressionModal.tsx`, render:

```text
Linear:
  Add rest between sets
  RestRangeEditor
  Remove rest

Heavy/Light:
  Add rest between sets
  Shared RestRangeEditor
  + Heavy override
  + Light override
  Heavy RestRangeEditor + Remove override
  Light RestRangeEditor + Remove override
  Remove rest
```

When adding an override, copy `shared`:

```ts
form.setHeavyLightRest(rest => rest ? { ...rest, heavy: { ...rest.shared } } : rest)
```

- [ ] **Step 5: Run progression UI and domain tests**

Run: `pnpm vitest run src/ui/features/progression/__tests__/SaveProgressionModal.test.tsx src/domain/progression`

Expected: PASS.

- [ ] **Step 6: Commit progression UI wiring**

```bash
git add src/ui/features/progression
git commit -m "feat: author progression rest ranges"
```

## Task 8: Wire Program Rest Authoring

**Files:**
- Modify: `src/ui/features/program/programFormTypes.ts`
- Modify: `src/ui/features/program/ProgramEditPage.tsx`
- Modify: `src/ui/features/program/components/ActivityEditor.tsx`
- Create: `src/ui/features/program/__tests__/ProgramEditPage.test.tsx`

- [ ] **Step 1: Add failing RTL behaviors**

Create a routed `ProgramNewPage` harness with real `makeTestDb()` providers. Add tests for:

```text
- adding positional rest starts at 60 / 60 / 60
- positional rest edits Min / Default / Max and Set all from default
- freestyle slot initially shows Add rest between sets
- adding freestyle rest reveals empty range fields; removing it hides them
- invalid positional or freestyle range ordering disables Create program
- saved positional and freestyle ranges reopen with persisted values
```

- [ ] **Step 2: Run program page tests to verify failure**

Run: `pnpm vitest run src/ui/features/program/__tests__/ProgramEditPage.test.tsx`

Expected: FAIL because program forms still expose scalar rest controls.

- [ ] **Step 3: Replace scalar program form fields**

In `programFormTypes.ts`:

```ts
export type RestActivityForm = {
  _key: string
  kind: 'rest'
  range: RestRangeFormValue
  label: string
}

export type ExerciseActivityForm = {
  _key: string
  kind: 'exercise'
  exerciseId: string
  role: SlotRole
  progressionId: string
  hlPick: '' | 'heavy' | 'light'
  fallbackSets: string
  fallbackQuantifierValue: string
  fallbackRestBetweenSets: RestRangeFormValue | null
}

export function defaultRestActivity(): RestActivityForm {
  return {
    _key: newId(),
    kind: 'rest',
    range: { minSeconds: '60', defaultSeconds: '60', maxSeconds: '60' },
    label: '',
  }
}
```

Initialize freestyle rest as `null`. Update `ProgramEditPage.tsx` conversion functions to map ranges between domain objects, form strings, and service numeric inputs. Make `isFormValid` require `restRangeFormError(range) === undefined` for every revealed editor.

- [ ] **Step 4: Render positional and optional freestyle editors**

In `ActivityEditor.tsx`, replace scalar `Duration (seconds)` with always-visible `RestRangeEditor` for positional rest. Replace scalar freestyle input with:

```text
Add rest between sets
RestRangeEditor
Remove rest
```

Use scope prefixes in labels so RTL can distinguish positional and freestyle range inputs.

- [ ] **Step 5: Run program UI, app, and persistence tests**

Run: `pnpm vitest run src/ui/features/program src/app/__tests__/program-authoring.service.test.ts src/persistence/repositories/__tests__/program.repo.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit program UI wiring**

```bash
git add src/ui/features/program
git commit -m "feat: author program rest ranges"
```

## Task 9: Verify The Full Retrofit Without Sweeping User Work

**Files:**
- Verify only: `docs/specs/program-definition.md`
- Verify only: `docs/superpowers/specs/2026-06-01-rest-ranges-design.md`

- [ ] **Step 1: Search for stale scalar and per-step production references**

Run:

```bash
grep -R "durationSeconds\\|restBetweenSets?: PositiveInt\\|restBetweenSets?: number" -n src --exclude='*.test.ts' --exclude='*.test.tsx'
```

Expected: no stale scalar production references. `restBetweenSets` remains only as range-shaped progression body and freestyle fallback properties.

- [ ] **Step 2: Typecheck**

Run: `pnpm typecheck`

Expected: PASS.

- [ ] **Step 3: Run the full test suite**

Run: `pnpm test`

Expected: PASS.

- [ ] **Step 4: Build production assets**

Run: `pnpm build`

Expected: PASS.

- [ ] **Step 5: Confirm documentation reconciliation remains user-owned**

Run:

```bash
diff -u <(git show HEAD:specs/program-definition.md) docs/specs/program-definition.md || true
git status --short
```

Expected: the diff still shows the range reconciliation and relocation. Implementation commits do not include `specs/program-definition.md`, `docs/specs/program-definition.md`, `docs/prompts/`, `TODO.md`, package files, `.superpowers/`, existing plans, or `scripts/`.

- [ ] **Step 6: Commit only any verification-driven implementation fixes**

Stage explicit rest-range source paths only. Do not use `git add -A`:

```bash
git add src/domain src/persistence src/ui src/app
git commit -m "fix: finish rest range retrofit"
```

Skip this commit when verification required no fixes.

## Self-Review

- Spec coverage: reusable primitive, owner reuse, body-level Linear rest, Heavy/Light shared rest with side overrides and fallback resolver, positional range, freestyle optional range, JSONB persistence, scalar migration, conflict rejection, reusable editor, optional add/remove controls, fixed-rest shorthand, inline validation, reopen persistence, positional `60 / 60 / 60`, docs boundary, and full verification are covered.
- Scope: workout execution timers, session-local adjustments, runtime quick actions, and timer grouping remain out of scope.
- Worktree safety: implementation commits use explicit paths and exclude the existing documentation reconciliation and unrelated user changes.
- Type consistency: domain uses `RestRangeInput` at inputs and `RestRange` after construction; persistence uses `RestRangePersisted`; UI uses `RestRangeFormValue`; Heavy/Light rest exists only on progression bodies.
- Placeholder scan: migration step states exact transform rules and conflict behavior; UI tasks enumerate the concrete behavior and state conversion contracts.
