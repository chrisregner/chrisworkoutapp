# Architecture Audit Fixes Design

Date: 2026-06-03

## Goal

Fix every issue in `docs/prompts/architecture-audit-issues` across the relevant
codebase patterns, not only the named examples. The work should also update the
project guidance and skill files so future agent work catches these issues
before they reappear.

## Scope

This design covers all 13 architecture audit prompts:

1. Progression Snapshot Semantics
2. Progression Delete View-State Cache
3. Zod Invariant Duplication
4. Program Mapper Missing Refs
5. Nullable Should Combine Resistance
6. Filter Boolean Type Guard
7. Program ID Non-Null Assertion
8. Program Component Direct Queries
9. Program Query Key Drift
10. Exercise Form Any Typing
11. Sort Order Boundary
12. Transaction Ownership Drift
13. Broad UI Cast Drift

## Cross-Codebase Pattern Sweep

Each fix must treat the prompt file as an entry point. If the implementation
changes a pattern, it must search the relevant layer or feature for siblings and
update every sibling that follows the same convention.

Examples:

- Query key normalization in `programKeys` must update all program query and
  invalidation callers.
- Moving direct component `useQuery` wiring to feature hooks must sweep sibling
  program-authoring components for the same drift.
- UI cast boundary helpers must be applied to the audited progression/program
  production offenders, not one isolated cast.
- Shape-only Zod validator changes must update comments and tests so the
  validator contract stays consistent.

The implementation report should name the sibling areas or search terms checked.

## Domain, Persistence, and App Boundaries

### Progression snapshots

`EquipmentPieceSnapshot.pieceId` is lineage metadata. The snapshot's embedded
`resistance` and `totalQuantity` are the historical truth. `DefinitionsService`
will stop validating progression snapshot `pieceId`s against the exercise's
current equipment pieces in both create and update flows.

The domain smart constructor remains responsible for valid UUID shape, positive
resistance, positive quantities, `quantityUsed <= totalQuantity`, resistance
requirements for resistance exercises, combinable-equipment rules, and
Heavy/Light invariants.

The implementation must sweep for any other live-piece validation around
progression snapshots and remove it if it contradicts the historical snapshot
rule.

### Shape-only Zod validators

`progressionBodySchema` will parse structure only. It will no longer use
`.min(1)` on `volumeSets`, `plannedSets`, or `plannedReps`; those are domain
invariants owned by `makeProgressionDef`.

Validator tests should prove that structurally valid but domain-invalid
progression bodies pass Zod parsing and then fail in the smart constructor.

### `should_combine_resistance`

`exercise_defs.should_combine_resistance` will become strict non-null persisted
state.

The migration will:

1. Backfill existing `NULL` values to `false`.
2. Make the column `NOT NULL`.

Then `schema.ts`, the row validator, and `rowToExerciseDef` will require a real
boolean and remove `?? false` normalization. The persistence sweep should check
for similar nullable-column normalization in production code and only change
true malformed-state hiding, not legitimate optional fields such as
descriptions.

### Program mapper missing references

`rowsToProgramDef` will throw `EntityNotFoundError` when a resolved exercise or
progression reference is missing. It must not throw generic `Error` or silently
omit a missing progression reference.

Persistence tests should cover both missing exercise and missing progression
reference cases.

### Small type escapes

`listExerciseDefs` will replace `.filter(Boolean) as string[]` with explicit
type-safe narrowing. `saveProgramDef` will remove `program.id!` by using the
materialized row id.

The implementation must sweep production source for the same boolean-filter
type escape and non-null assertion pattern.

### Transaction ownership

The codebase will codify the current pragmatic split:

- Repositories may own transactions for one aggregate's internal child-row
  persistence, such as replacing equipment pieces or program child rows.
- App services own transactions for composed use cases spanning separate
  concerns, such as writing a progression plus its view state.
- Repositories that participate in composed writes should accept `DbOrTx`.

Do not make `progression_view_state` part of `ProgressionDef`; presentation
state stays outside domain aggregates.

## UI Query and Cache Consistency

### Progression delete view-state cache

`useDeleteProgression` will pass the deleted `progressionId` to the invalidation
helper. `invalidateProgressionAfterDelete` will invalidate the by-exercise
progression list and remove `progressionKeys.viewState(progressionId)`, because
the underlying view-state row is cascade-deleted.

Testing should cover the user-observable behavior where applicable; direct query
key internals should not be asserted in UI tests.

### Program query keys

`programKeys` will match sibling feature conventions by exposing both
`lists()` and concrete `list()`. `programQueries.list` and invalidation helpers
will use the normalized concrete key.

All program query and invalidation callers must be updated in the same pass.

### Program component direct queries

`ExerciseActivityEditor` will stop calling `useQuery` directly with query
factories. It will use feature hooks such as `useExerciseList` and
`useProgressionsByExercise`.

If `useProgressionsByExercise` needs nullable or enabled support, add it to the
hook rather than keeping ad hoc query wiring in the component. Sweep sibling
program UI components for the same direct-query drift.

## UI Type Boundaries

### Sort-order presentation contract

Progression sort order is persisted presentation state, but UI must not import
its public type from a persistence repository file. The implementation will move
or re-export `SortColumn`, `SortDirection`, and `SortOrder` through an app/UI
safe boundary, then update provider, hook, and query code to use that contract.

Persistence will still validate and store the same shape. No domain type or
domain smart constructor will be introduced for sort order.

### Exercise form typing

`EquipmentSection` and `CountingSection` will replace `UseFormReturnType<any>`
with the concrete save-exercise form type or a generic that preserves field
typing without loosening the form contract.

### UI boundary helpers and type guards

Production UI should not scatter raw casts for boundary conversion. The
implementation will add small UI-safe helpers or type guards for:

- branded primitive erasure needed by forms, labels, route params, and Mantine
  values;
- Mantine select/radio values that must narrow to domain/UI unions, such as
  slot roles and Heavy/Light picks.

The audited progression/program production offenders should use these helpers.
Test-only casts may remain unless they represent the same production pattern or
block typecheck.

## Guidance and Skill Ecosystem

The prevention layer includes both top-level guidance and project-local skills.

Update `AGENTS.md` / `CLAUDE.md` to clarify:

- audit fixes must sweep sibling patterns across the relevant codebase area;
- Zod validators parse shape only; invariants stay in smart constructors;
- progression snapshot `pieceId`s are not live equipment references in services
  either;
- UI must not import presentation-state contracts from persistence repository
  files;
- UI casts belong inside named boundary helpers or tight type guards;
- transaction ownership follows the repository-for-single-aggregate,
  service-for-composed-use-case split.

Update `.agents/skills/chrisworkoutapp-architecture/SKILL.md` with the same
durable architectural rules, especially transaction ownership, presentation
state type boundaries, snapshot semantics at service boundaries, and strict
persistence boundary reads.

Update `.agents/skills/chrisworkoutapp-testing/SKILL.md` with expected regression
coverage for:

- shape-only validator contracts;
- typed missing-reference errors;
- cache invalidation behavior through user-visible UI where possible;
- migrations that make persisted columns stricter.

Update `.agents/skills/finish-development-work/SKILL.md` so completion requires
reporting sibling areas or search terms checked whenever a shared pattern
changed.

## Testing and Verification

Expected focused tests:

- App service tests for progression create/update accepting historical snapshot
  `pieceId`s while still rejecting true domain invariant failures.
- Persistence validator tests for shape-only progression body parsing.
- Migration/persistence tests for strict `should_combine_resistance`.
- Persistence mapper tests for typed missing exercise and progression refs.
- UI integration or hook-adjacent tests for observable query/cache behavior
  where existing test surfaces support it.
- Typecheck coverage for concrete exercise form typing and UI type guards.

Verification should run focused tests first, then:

```bash
pnpm typecheck
git diff --check
```

Run the full test suite and build if the final diff's blast radius warrants it.
Report any skipped checks and residual risk explicitly.

## Non-Goals

- Do not make the app more generic or add new product behavior beyond the audit
  fixes.
- Do not move presentation state into domain aggregates.
- Do not introduce repository interfaces, DTO layers, or broad architecture
  abstractions.
- Do not rewrite all test-only casts unless needed for the production pattern or
  verification.
