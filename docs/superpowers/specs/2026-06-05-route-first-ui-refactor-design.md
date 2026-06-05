# Route-First UI Refactor Design

## Context

The current UI has several mobile usability problems:

- Equipment and exercise list cards expand into dense management surfaces.
- Program authoring nests microcycle, day, activity, and rest editors in one long vertical form.
- Progression authoring is a full-screen modal that mixes setup controls, rest controls, sort controls, and the grid in one scroll surface.
- Repeated inline buttons compete with primary tap targets.
- Bordered containers and cards are used to express hierarchy where navigation would be clearer.
- The root route still renders `Hello world`, so the app does not yet open on the rolling-rotation workflow described by the project spec.

The refactor should address the broader UI shape, not only the nested program editor.

## Goals

1. Move authoring and detail workflows from expanding cards/full-screen modals to real routes.
2. Make mobile navigation shallow at each step by showing one working level at a time.
3. Preserve existing domain, app service, persistence, and query boundaries.
4. Introduce small shared UI patterns for page structure and repeated controls.
5. Adjust tests as part of each phase, following `chrisworkoutapp-testing`.

## Non-Goals

- No domain model changes unless implementation discovers a real UI/domain mismatch.
- No account, calendar, sync, charting, or generic fitness-app features.
- No pixel-perfect visual regression infrastructure in this pass.
- No mocking libraries in tests.
- No route-level persistence of draft form state unless a concrete interruption-recovery requirement is added.

## Navigation Model

Move durable screens to routes:

- `/` - rolling-rotation home surface.
- `/equipments` - compact equipment list.
- `/equipments/new` - create equipment form.
- `/equipments/:id` - equipment detail.
- `/equipments/:id/edit` - edit equipment form.
- `/exercises` - compact exercise list.
- `/exercises/new` - create exercise form.
- `/exercises/:id` - exercise detail with progression list.
- `/exercises/:id/edit` - edit exercise form.
- `/exercises/:exerciseId/progressions/new` - create progression builder.
- `/progressions/:id` - view progression builder.
- `/progressions/:id/edit` - edit progression builder.
- `/programs` - compact program list.
- `/programs/new` - create program stack editor.
- `/programs/:id/edit` - edit program stack editor.

Delete confirmations remain modals because they are short, focused, and intentionally interruptive. Menus, combobox dropdowns, and small pickers may remain transient UI. Multi-section authoring forms should not remain full-screen modals.

## Shared UI Patterns

Add a small reusable UI pattern layer under `src/ui/components`:

- `PageHeader`: title, optional back action, optional trailing actions.
- `ActionFooter`: sticky bottom action area for save/cancel/create on long mobile forms.
- `ListRow`: compact tappable row with title, summary, optional badges, and optional trailing overflow action.
- `SectionList`: unframed grouped rows for detail screens and stack-editor summaries.
- `OverflowActions`: shared edit/delete/move/invert action menu pattern.
- Program stack navigation hook local to the program feature: keeps one `ProgramForm` state while drilling into overview, microcycle, day, and activity screens.

These are UI-only patterns. They must not introduce new domain abstractions or persistence contracts.

## Equipment Refactor

Current issue: `EquipmentCard` expands into a mini detail page and table inside the list.

Design:

- `/equipments` renders compact rows: name, unit, piece count, combinable state.
- Tapping a row navigates to `/equipments/:id`.
- Detail shows metadata and sorted pieces in a scannable section list.
- Edit/delete actions live in the detail header or overflow menu.
- Create/edit uses routes instead of `AddEquipmentModal`.
- Piece editing uses stable row dimensions, large remove buttons, and a sticky save footer.

Expected test changes:

- Convert modal create/edit tests into route tests.
- Add list-to-detail navigation coverage.
- Preserve existing create, update, validation, and delete user-observable behavior coverage.

## Exercise Refactor

Current issue: `ExerciseCard` expands into tracked-by/equipment/progression management, and progression creation is buried inside that expanded card.

Design:

- `/exercises` renders compact rows: name, quantifier, equipment summary.
- Tapping a row navigates to `/exercises/:id`.
- Detail shows exercise metadata, equipment relationship, combine-resistance state, and progressions.
- Progression creation starts from exercise detail.
- Create/edit uses routes instead of `SaveExerciseModal`.
- Delete remains a confirmation modal.

Expected test changes:

- Convert exercise modal tests into route tests.
- Add list-to-detail and detail-to-edit coverage.
- Add progression entry navigation coverage from exercise detail.
- Keep tests focused on visible outcomes, not query-key internals.

## Program Refactor

Current issue: `ProgramEditPage` renders microcycle, day, activity, exercise/rest, and rest range editors all at once using nested bordered stacks.

Design:

- Keep one `ProgramForm` state and one final save boundary.
- Replace visual nesting with stack navigation:
  - Overview screen: program name and microcycle summaries.
  - Microcycle screen: label and day summaries.
  - Day screen: label, validation status, and activity summaries.
  - Activity screen: one exercise or rest activity editor.
- Back/done navigation returns to the previous stack level without losing unsaved state.
- Move, invert, and delete actions use overflow menus where inline buttons crowd mobile.
- The final save/create action stays available through a sticky footer or consistent header/footer action.
- Existing app service calls remain the persistence boundary.

Expected test changes:

- Add behavior inventory for stack navigation:
  - entering a microcycle shows its days;
  - entering a day shows its activities;
  - entering an activity shows the correct editor;
  - back/done preserves unsaved edits;
  - moving/inverting/removing still updates visible summaries;
  - invalid nested forms disable save/create at the correct public surface.
- Existing rest range tests remain, but screen-scoped labels may replace all-at-once labels where appropriate.
- Persistence and cache invalidation coverage remains through real PGLite/services.

## Progression Refactor

Current issue: `SaveProgressionModal` combines naming, axes, resistance configuration, sort, rest, grid selection, heavy/light pairing, delete actions, and save actions in one full-screen modal.

Design:

- Replace the modal with builder routes.
- Existing progressions open at `/progressions/:id` in view mode. Edit actions navigate to `/progressions/:id/edit`.
- Reuse `useSaveProgressionForm` where practical so behavior remains stable.
- Split the builder into local sections:
  - Basics: name, kind, view/edit state.
  - Axes: sets and reps/seconds.
  - Resistance: unloaded, non-combinable, or combinable configuration.
  - Rest: linear or heavy/light rest ranges.
  - Sort: row/column priority.
  - Grid: primary working surface.
- Keep the grid easy to reach and visually dominant.
- Keep selected step count and heavy/light pending state near the grid.
- Use dense controls with stable dimensions for chips, ranges, and combinable resistance drafts.
- Delete remains a confirmation modal reachable from the builder.

Expected test changes:

- Convert `SaveProgressionModal` tests into builder route tests or focused component tests only where the component owns a real user-observable behavior.
- Preserve coverage for:
  - create/update;
  - view/edit transitions;
  - delete;
  - linear grid selection;
  - heavy/light pending and pair creation;
  - resistance variants;
  - rest range behavior;
  - persisted sort order and stale sort eviction behavior;
  - remount/reopen persistence boundaries.
- Tests must assert visible outcomes through real providers and PGLite.

## Home Surface

Current issue: `/` renders `Hello world`.

Design:

- Replace it with a simple rolling-rotation home surface.
- If full workout execution state is not ready, the first version can be a real navigation/status surface:
  - selected/available program summary when data exists;
  - clear empty state when no program exists;
  - primary entry to programs;
  - no calendar framing.
- The home route must reinforce "next workout in rotation" as the app's conceptual center.

Expected test changes:

- Add empty-state test for no programs.
- Add populated-state/navigation test once the supporting data is available.
- Do not add speculative workout-start tests until the app service exists.

## Visual Hierarchy and Control Sweep

After route structure lands, do a sibling sweep across changed UI surfaces:

- Remove nested cards inside cards.
- Prefer section rows and clear page navigation over collapses for dense detail.
- Keep cards for repeated list items only when they are not nested.
- Replace repeated inline edit/delete/move buttons with overflow menus where they compete with primary actions.
- Use icon buttons with accessible names and stable touch target sizes.
- Use sticky footers for long forms.
- Ensure text fits within controls at mobile widths.
- Keep color usage functional and restrained.

## Testing Requirements

All test work must conform to `chrisworkoutapp-testing`.

For UI tests:

- Use React Testing Library with `renderWithProviders`.
- Use real in-memory PGLite via `makeTestDb()`.
- Use real services and real repositories.
- Do not use mocking libraries or shallow rendering.
- Query by role, label, and text before considering `data-testid`.
- Use `userEvent`.
- Assert user-visible outcomes: rendered text, enabled/disabled controls, navigation result, saved data after remount, and visible list/detail changes.
- Do not assert hook calls, TanStack Query internals, query keys, or component state.
- Put a behavior inventory comment block at the top of new or rewritten UI test files.
- Enumerate every user-observable behavior and test each once at the correct level.

For non-UI changes, follow the owning layer:

- Domain changes require pure tests and property tests where invariants are non-trivial.
- Persistence changes require real PGLite round-trip and error-path tests.
- App service changes require real PGLite and real repo orchestration tests.

If a test requires mocks to be practical, treat that as a design smell and refactor the production boundary or test at a higher integration level.

## Implementation Phases

1. Shared page/control patterns and home route status surface.
2. Equipment route refactor and tests.
3. Exercise route/detail/progression-entry refactor and tests.
4. Program stack editor refactor and tests.
5. Progression builder route refactor and tests.
6. Final visual hierarchy and control sibling sweep with test adjustments.

Each phase should leave the app buildable and the relevant tests passing before the next phase starts.

## Implementation Defaults

- Progression view and edit use separate routes: `/progressions/:id` and `/progressions/:id/edit`.
- Program stack state lives in a feature-local hook, not a generic cross-feature navigator, unless implementation reveals an existing shared pattern.
- Equipment and exercise create/edit routes may share feature-local form components, but screen components remain route-specific so page headers, actions, and navigation are explicit.
