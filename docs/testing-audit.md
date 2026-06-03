# Testing Pattern Audit

Date: 2026-06-03

## Summary

The test suite is broadly healthy and aligned with the project's testing
strategy. The most important patterns are already in place:

- Domain tests are pure TypeScript and use `fast-check` where invariants need
  proof beyond examples.
- Persistence and app tests use real in-memory PGLite through `makeTestDb()`.
- UI feature tests mostly use React Testing Library with real providers,
  services, TanStack Query, Mantine, router, and PGLite through
  `renderWithProviders()`.
- No `vi.mock`, `jest.mock`, `fireEvent`, `data-testid`, skipped tests, or
  focused tests were found in `src`.

The suite is not drifting in a dangerous direction yet. The main issues are
localized: a few UI tests assert implementation callbacks or DOM structure, some
tests use type casts as escape hatches, and app/persistence coverage is uneven
around list/update/delete paths.

## Patterns To Keep

### No Mocking Across Layer Boundaries

This is the strongest pattern in the suite. Repository and service tests use
real PGLite instead of mocked DB/repo behavior. UI tests usually render through
the real provider stack instead of mocked services.

Keep this rule strict. It is what makes the tests valuable for this architecture.

### Domain: Examples Plus Properties

The best domain tests combine diagnostic example cases with property tests. Good
templates:

- `src/domain/equipment/__tests__/equipment.test.ts`
- `src/domain/rest/__tests__/restRange.test.ts`
- `src/domain/progression/__tests__/plannedAxes.test.ts`

These tests prove non-trivial invariants while still producing readable failure
diagnostics.

### Persistence: Real Round Trips And Re-validation

The persistence tests generally test the right thing: saving, reading, mapping,
and re-validating domain objects through the real database. The validator tests
also correctly protect the "shape-only, re-parse don't redefine" rule.

Keep validator tests focused on structural malformation versus domain-invalid
values that smart constructors should reject.

### UI: Behavior Inventories

Many UI tests start with a behavior inventory and then map one `it(...)` to each
observable behavior. That pattern is worth preserving. It keeps UI tests
anchored to what the user sees instead of component internals.

Good examples:

- `src/ui/features/equipment/__tests__/EquipmentListPage.test.tsx`
- `src/ui/features/exercise/__tests__/ExerciseListPage.test.tsx`
- `src/ui/features/progression/__tests__/SaveProgressionModal.test.tsx`

## Drift To Fix

### Domain Guard Coverage Is Uneven

Some smart constructor branches are covered only indirectly through primitive
tests or larger invariant tests. Add diagnostic example coverage for missing
branches in:

- `src/domain/progression/progression.ts`
- `src/domain/program/program.ts`

Specific gaps found:

- Progression top-level `id` and `name` parsing.
- Progression `VolumeSet` `sets` and `quantifierValue` positivity.
- Progression snapshot fields: `pieceId`, `resistance`, `totalQuantity`,
  `quantityUsed`.
- Program fallback `sets` and `quantifierValue`.
- Program, microcycle, and day ID parsing.

Also add property coverage for `volumeOf` and `totalResistance`, especially
additivity, monotonicity, and bodyweight/empty-resistance behavior.

### Some Throw Assertions Are Too Loose

A few domain tests use bare `toThrow()`. Prefer `toThrow(InvariantViolationError)`
or a focused diagnostic assertion when the branch can be isolated. Message regex
assertions are useful only when the message itself is part of the contract.

### Test Type Casts Are Leaking Into The Suite

There are test-only casts such as `as unknown as ...`, `any[]`, and broad
non-null assertions. Some are pragmatic, but they weaken the project's
"don't lie to the compiler" standard.

Examples to clean up:

- `src/domain/progression/__tests__/progression.test.ts`
- `src/app/__tests__/definitions.service.test.ts`
- `src/domain/program/__tests__/program.test.ts`
- `src/persistence/client.test.ts`

Prefer type narrowing helpers, domain builders, or inserting malformed data at
real trust boundaries instead of forcing impossible typed values.

### App And Repository Coverage Has Gaps

`DefinitionsService` has good create-path and regression coverage, but several
public methods need direct service tests:

- `listEquipment`
- `listExercises`
- `updateExercise`
- `deleteEquipment`
- `deleteExercise`
- `updateProgression`
- `deleteProgression`
- happy-path `listProgressionsByExercise`

Repository gaps:

- `ProgressionRepository.listProgressionsByExercise`
- `ExerciseRepository.listExerciseDefs`
- corrupt-read validation for `progression_view_state.sort_order`

Round-trip assertions should also be strengthened where they currently check
only one or two fields of a reconstructed aggregate.

### UI Leaf Component Tests Need A Named Exception

Some UI tests render leaf components directly with Mantine and assert callback
payloads via `vi.fn()`:

- `src/ui/features/progression/__tests__/SortPriorityControl.test.tsx`
- `src/ui/features/progression/__tests__/ProgressionGrid.test.tsx`
- `src/ui/components/__tests__/RestRangeEditor.test.tsx`

That can be acceptable for pure presentational controls, but it should be a
documented exception. The default UI test should remain:

```text
renderWithProviders -> user action -> user-visible outcome
```

Do not let callback-focused tests spread into feature workflows.

### Some UI Tests Are Brittle Against Markup Changes

Several tests rely on DOM traversal, button indexes, `closest`, `parentElement`,
or SVG/icon lookup. Replace these with role, label, and text queries where
possible. If a query is hard to write, improve the component's accessible name.

Examples:

- `src/ui/features/progression/__tests__/SortPriorityControl.test.tsx`
- `src/ui/features/exercise/__tests__/DeleteExerciseModal.test.tsx`
- `src/ui/features/exercise/__tests__/SaveExerciseModal.test.tsx`
- `src/ui/features/progression/__tests__/SaveProgressionModal.test.tsx`
- `src/ui/features/equipment/__tests__/AddEquipmentModal.test.tsx`

### Loading And Error States Are Under-tested

List/page components render loaders and alerts, but tests mostly cover empty,
list, navigation, validation, and persistence behavior. Add focused coverage for
loading/error states only where the state is user-observable and meaningful.

Relevant components:

- `EquipmentListPage`
- `ExerciseListPage`
- `ProgramListPage`
- `ProgramEditPage`

### Suite Organization Drift

`src/persistence/client.test.ts` is outside the documented
`src/persistence/__tests__/` convention. Move it if the convention matters.

Vitest currently uses `jsdom` globally. The testing standard says UI tests
should use `jsdom`, while domain/persistence/app tests should run in `node`.
Consider Vitest projects or per-file environment pragmas so non-UI tests do not
run in a browser-like environment.

Script tests under `scripts/dev-db-bridge` use Node's built-in test runner and
are excluded from Vitest. That may be reasonable, but it should be documented as
a deliberate exception.

## Recommended Fix Order

1. Remove test type escapes in existing tests where helper narrowing is easy.
2. Add missing app/repository coverage for public methods and corrupt reads.
3. Add missing domain guard/property coverage.
4. Replace brittle UI selectors with accessible queries, improving component
   labels where needed.
5. Decide and document the direct-render exception for pure UI leaf components.
6. Move `src/persistence/client.test.ts` or update the convention.
7. Split Vitest config into node and jsdom environments.

## Bottom Line

The current testing pattern is good. The main thing to avoid is relaxing the
integration-first discipline. Keep mocks out, keep testing through real layer
boundaries, and clean up the localized drift before it becomes precedent.
