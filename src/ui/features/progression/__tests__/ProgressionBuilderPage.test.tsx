// ─────────────────────────────────────────────────────────────────────────────
// ProgressionBuilderPage behavior inventory
//
// Empty state
// - when routed to a new progression with empty inputs, the progression grid
//   shows its instructional hint
//
// Validation / blocked save
// - when name is empty or no cells are selected, the Save button is disabled
// Happy path (linear — the route builds linear progressions by default)
// - when the user fills name, sets, reps, picks a no-equipment resistance and
//   selects a cell, Save persists the progression and returns to exercise detail
// - when the exercise has non-combinable equipment, toggling a piece button
//   adds a config row to the grid and that row's cell saves through to the db
//
// Combinable equipment
// - when the user opens the "Add configuration" draft, sets a piece quantity
//   and confirms, a chip for the new config is shown
// - when the user tries to confirm a duplicate combinable configuration, the
//   builder surfaces "Configuration already added" without adding a duplicate
//
// Edit mode
// - when routed to an existing progression, the route renders in view mode
//   with the existing name pre-filled and no Save button visible
// - when the user clicks the Edit pencil, fields become editable and Save
//   appears; clicking Cancel returns to view mode
// - when the user edits fields and clicks Cancel, the form resets to the
//   persisted values (no stale edits leak into the next edit session)
// - when the user edits the name and saves, the persisted progression is
//   updated
// - regression: after saving an edit, returning to /progressions/:id through the
//   same query client shows the updated detail, not the stale cached detail
// - regression: editing an exercise refreshes cached progression detail exercise context
//
// View mode load round-trip — what the user sees reflects what was saved
// - when rendered on a saved progression, sets and reps chips and the grid's
//   numbered step cells reflect the saved volumeSets
// - when rendered on a progression for non-combinable equipment, only the
//   saved pieces show as selected piece buttons
// - when rendered on a progression for combinable equipment, the saved
//   resistanceSource is rendered as a config chip (no Remove control in view)
// - regression: when the builder is mounted directly from a detail route,
//   step cells still render for
//   non-combinable equipment
//
// Edit mode round-trip — changes to grid/equipment persist
// - when editing a progression and adding a new cell, Save persists the
//   additional volumeSet
// - when editing a progression for non-combinable equipment, toggling on a
//   new piece and selecting its cell persists the new resistanceSource
//
// Delete
// - when the user clicks the trash icon in view mode and confirms, the
//   progression is removed and the route returns to exercise detail
// - when the user opens the delete confirm and cancels, the progression is
//   kept and the view route remains open
// - regression: after deleting from the route view, returning to /progressions/:id
//   through the same query client shows not found, not stale cached detail
//
// Server error → human message
// - when the exercise referenced by the builder is deleted before save, the
//   builder surfaces the EntityNotFoundError message in an alert (typed error
//   bubbles as readable UI)
// - regression: when route mode/id changes after a save error, the previous
//   save mutation alert is cleared
//
// Heavy/Light
// - when kind="heavyLight", picking a heavy cell then a light cell forms a
//   step labeled H1/L1; Save persists the body as { kind: 'heavyLight', ... }
// - re-tapping the pending heavy cell clears it
// - clicking ✕ on a step list row removes that pair; other steps unaffected
// - invariant violation (heavy.resistance <= light.resistance, or
//   light.volume <= heavy.volume) surfaces via the typed domain error in the
//   Alert on Save; persistence is untouched
// - viewing an existing HeavyLight progression renders both halves with the
//   H{n}/L{n} step labels in view mode
// - when the sets/reps chip backing the pendingHeavy cell is removed, the
//   pending-heavy state clears (cell-validity filter)
// - viewing an existing HeavyLight progression on combinable equipment
//   renders both halves with H1/L1 labels and no Save (view mode)
//
// Rest ranges
// - linear rest can be added, set-all from default, removed, and persisted
// - invalid revealed linear rest disables Save and shows an inline error
// - returning to a saved linear progression restores its rest range
// - cancelling linear rest edits or returning to the route restores persisted values
// - heavy/light rest can be added with shared values and optional overrides
// - a new heavy/light override copies the current shared range
// - heavy/light overrides and the whole rest section can be removed
// - saving heavy/light rest emits numeric shared and override ranges
// - returning to a saved heavy/light progression restores shared and override ranges
// - cancelling heavy/light rest edits or returning to the route restores persisted values
// - invalid heavy/light override ordering disables Save and shows an inline error
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest'
import { Button } from '@mantine/core'
import { screen, waitFor, within } from '@testing-library/react'
import { useNavigate } from 'react-router-dom'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { App } from '../../../App'
import { DefinitionsService } from '../../../../app'
import type { EquipmentDef, ExerciseDef, ProgressionDef } from '../../../../domain'
import { makeTestDb } from '../../../../persistence/testing'
import { idValue } from '../../../boundaries/domainValues'

// ── Helpers ──────────────────────────────────────────────────────────────────

function progressionPath({
  exercise,
  progression,
  kind,
}: {
  exercise: ExerciseDef
  progression?: ProgressionDef
  kind?: 'linear' | 'heavyLight'
}) {
  if (progression) return `/progressions/${idValue(progression.id)}`
  return `/exercises/${idValue(exercise.id)}/progressions/new?kind=${kind ?? 'linear'}`
}

/** Tiny harness: provides a real "Open" button that navigates to the route
 *  under test, then lets App render the route page through production routing. */
function RouteHarness({
  exercise,
  progression,
  kind,
}: {
  exercise: ExerciseDef
  progression?: ProgressionDef
  kind?: 'linear' | 'heavyLight'
}) {
  const navigate = useNavigate()
  return (
    <>
      <Button onClick={() => navigate(progressionPath({ exercise, progression, kind }))}>Open</Button>
      <App />
    </>
  )
}

function ProgressionExerciseInvalidationHarness({
  exercise,
  progression,
}: {
  exercise: ExerciseDef
  progression: ProgressionDef
}) {
  const navigate = useNavigate()
  return (
    <>
      <Button onClick={() => navigate(`/progressions/${idValue(progression.id)}`)}>Open progression</Button>
      <Button onClick={() => navigate(`/exercises/${idValue(exercise.id)}/edit`)}>Edit exercise</Button>
      <App />
    </>
  )
}

/** Mirrors ProgressionsSection's route-entry pattern: the page is mounted
 *  directly from an initial route entry. */
function DirectRouteHarness(_: {
  progression: ProgressionDef
}) {
  return <App />
}

function RouteSwitchHarness({
  firstExercise,
  secondExercise,
}: {
  firstExercise: ExerciseDef
  secondExercise: ExerciseDef
}) {
  const navigate = useNavigate()
  return (
    <>
      <Button onClick={() => navigate(progressionPath({ exercise: firstExercise }))}>Open first</Button>
      <Button onClick={() => navigate(progressionPath({ exercise: secondExercise }))}>Open second</Button>
      <App />
    </>
  )
}

function KindSwitchHarness({ exercise }: { exercise: ExerciseDef }) {
  const navigate = useNavigate()
  return (
    <>
      <Button onClick={() => navigate(progressionPath({ exercise, kind: 'heavyLight' }))}>Open heavy/light</Button>
      <Button onClick={() => navigate(progressionPath({ exercise, kind: 'linear' }))}>Open linear</Button>
      <App />
    </>
  )
}

type Seed = {
  service: DefinitionsService
  exerciseBodyweight: ExerciseDef
  exerciseFixed: ExerciseDef // non-combinable equipment
  equipmentFixed: EquipmentDef
  exerciseCombinable: ExerciseDef // combinable equipment
  equipmentCombinable: EquipmentDef
}

async function seedFixtures(): Promise<{ db: Awaited<ReturnType<typeof makeTestDb>>; seed: Seed }> {
  const db = await makeTestDb()
  const service = new DefinitionsService(db)

  const equipmentFixed = await service.createEquipment({
    name: 'Kettlebells',
    isCombinable: false,
    unit: 'kg',
    pieces: [
      { resistance: 12, quantity: 1, position: 0 },
      { resistance: 16, quantity: 1, position: 1 },
    ],
  })
  const equipmentCombinable = await service.createEquipment({
    name: 'Plates',
    isCombinable: true,
    unit: 'kg',
    pieces: [
      { resistance: 5, quantity: 4, position: 0 },
      { resistance: 10, quantity: 2, position: 1 },
    ],
  })

  const exerciseBodyweight = await service.createExercise({
    name: 'Pushup',
    quantifierType: 'reps',
    equipmentId: null,
  })
  const exerciseFixed = await service.createExercise({
    name: 'KB Swing',
    quantifierType: 'reps',
    equipmentId: equipmentFixed.id as string,
  })
  const exerciseCombinable = await service.createExercise({
    name: 'Squat',
    quantifierType: 'reps',
    equipmentId: equipmentCombinable.id as string,
    shouldCombineResistance: true,
  })

  return {
    db,
    seed: {
      service,
      exerciseBodyweight,
      exerciseFixed,
      equipmentFixed,
      exerciseCombinable,
      equipmentCombinable,
    },
  }
}

/** Find the cell buttons in a given grid row via cell aria-label, which always
 *  begins with "{resistanceLabel}, {sets} sets, ...". Accepts a regex matching
 *  that prefix (e.g. /^Unloaded, 3 sets,/). */
function findCellButtonsForRow(rowLabel: RegExp): HTMLElement[] {
  return screen.getAllByRole('button').filter(btn => {
    const label = btn.getAttribute('aria-label')
    return label !== null && rowLabel.test(label)
  })
}

/** Add an integer value via a ChipList scoped under a fieldset (legend).
 *  `findByRole` retries until the route page finishes rendering the section. */
async function addChip(user: ReturnType<typeof import('@testing-library/user-event').default.setup>, legend: RegExp, value: number) {
  const group = await screen.findByRole('group', { name: legend })
  const input = within(group).getByPlaceholderText(/e\.g\./i)
  await user.type(input, String(value))
  await user.click(within(group).getByRole('button', { name: 'Add' }))
}


// ── Tests ────────────────────────────────────────────────────────────────────

describe('ProgressionBuilderPage', () => {
  it('shows the empty progression-grid hint when routed to with no inputs', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    expect(
      await screen.findByText(/add sets, reps, and resistance to see the grid/i),
    ).toBeInTheDocument()
  })

  it('disables Save while name is empty or no cells are selected', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    const saveBtn = await screen.findByRole('button', { name: 'Save' })
    expect(saveBtn).toBeDisabled()

    // Even after typing a name, no cells → still disabled.
    await user.type(screen.getByLabelText('Name'), 'Linear A')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('saves a new bodyweight + ad-hoc resistance progression and returns to exercise detail', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'Linear A')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)

    // Bodyweight gives an implicit "Unloaded" config — the grid has one row
    // (Unloaded, 3 sets) and one column (5 reps), hence one cell button.
    expect((await screen.findAllByText(/Unloaded/i)).length).toBeGreaterThan(0)
    const cells = findCellButtonsForRow(/^Unloaded, 3 sets,/i)
    expect(cells.length).toBeGreaterThanOrEqual(1)
    await user.click(cells[0]!)

    // Footer step counter confirms selection.
    expect(await screen.findByText(/1 step selected/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save' }))

    // Route returns → "Open" button (outside App) remains and builder title is gone.
    await waitFor(() => {
      expect(screen.queryByText('Add Progression')).not.toBeInTheDocument()
    })

    // Verify persistence via service.
    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseBodyweight.id as string,
    )
    expect(persisted).toHaveLength(1)
    expect(persisted[0]!.name).toBe('Linear A')
  })

  it('refreshes cached exercise context after editing the exercise', async () => {
    const { db, seed } = await seedFixtures()
    const progression = await seed.service.createProgression({
      name: 'Pushup Linear',
      exerciseId: idValue(seed.exerciseBodyweight.id),
      body: {
        kind: 'linear',
        volumeSets: [{
          sets: 3,
          quantifierValue: 5,
          resistanceSource: [],
        }],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <ProgressionExerciseInvalidationHarness
        exercise={seed.exerciseBodyweight}
        progression={progression}
      />,
      { db },
    )

    await user.click(screen.getByRole('button', { name: 'Open progression' }))
    expect(await screen.findByRole('heading', { name: 'Progression' })).toBeInTheDocument()
    expect(screen.getByText('Pushup')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit exercise' }))
    expect(await screen.findByRole('heading', { name: /edit exercise/i })).toBeInTheDocument()
    const name = screen.getByLabelText(/name/i)
    await user.clear(name)
    await user.type(name, 'Pushup Plus')
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    expect(await screen.findByRole('heading', { name: 'Pushup Plus' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open progression' }))
    expect(await screen.findByRole('heading', { name: 'Progression' })).toBeInTheDocument()
    expect(screen.getByText('Pushup Plus')).toBeInTheDocument()
    expect(screen.queryByText('Pushup')).not.toBeInTheDocument()
  })

  it('saves a non-combinable equipment selection by toggling a piece button', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'KB linear')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 8)

    // Non-combinable equipment seeds configs for ALL pieces by default — both
    // 12kg and 16kg rows are pre-populated. Pick the 16kg row's cell.
    expect((await screen.findAllByText(/16kg/)).length).toBeGreaterThan(0)

    const cells = findCellButtonsForRow(/^16kg, 3 sets,/)
    expect(cells.length).toBeGreaterThanOrEqual(1)
    await user.click(cells[0]!)

    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByText('Add Progression')).not.toBeInTheDocument()
    })

    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseFixed.id as string,
    )
    expect(persisted).toHaveLength(1)
    expect(persisted[0]!.name).toBe('KB linear')
    expect(persisted[0]!.body.kind).toBe('linear')
  })

  it('adds a chip for a new combinable configuration via the draft form', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseCombinable} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.click(await screen.findByRole('button', { name: /add configuration/i }))

    // Draft form is identified by its "New configuration" header. The pieces
    // each render <Text>{resistance}{unit}</Text> + a NumberInput.
    const draftHeader = await screen.findByText(/new configuration/i)
    const draftForm = draftHeader.closest('div') as HTMLElement
    // Walk up until we find the form container with the per-piece rows.
    const fiveKgRow = within(draftForm).getByText('5kg').closest('div')!
    const fiveKgInput = within(fiveKgRow as HTMLElement).getByRole('textbox')
    await user.clear(fiveKgInput)
    await user.type(fiveKgInput, '2')

    // Confirm the draft via its scoped "Add" button.
    await user.click(within(draftForm).getByRole('button', { name: 'Add' }))

    // A 10kg badge (2 × 5kg) should now appear with a "Remove 10kg" button.
    expect(
      await screen.findByRole('button', { name: /remove 10kg/i }),
    ).toBeInTheDocument()
  })

  it('shows "Configuration already added" when a duplicate combinable config is confirmed', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseCombinable} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    // Add 1×5kg config (total 5kg).
    async function addOne5kg() {
      await user.click(await screen.findByRole('button', { name: /add configuration/i }))
      const draftHeader = await screen.findByText(/new configuration/i)
      const draftForm = draftHeader.closest('div') as HTMLElement
      const fiveKgRow = within(draftForm).getByText('5kg').closest('div')!
      const fiveKgInput = within(fiveKgRow as HTMLElement).getByRole('textbox')
      await user.clear(fiveKgInput)
      await user.type(fiveKgInput, '1')
      await user.click(within(draftForm).getByRole('button', { name: 'Add' }))
    }

    await addOne5kg()
    // Wait for the chip to confirm first add closed the draft.
    expect(
      await screen.findByRole('button', { name: /remove 5kg/i }),
    ).toBeInTheDocument()

    // Try the same config again.
    await addOne5kg()
    expect(
      await screen.findByText(/configuration already added/i),
    ).toBeInTheDocument()
  })

  it('renders an existing progression in view mode with the name pre-filled and no Save', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Existing Linear',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    // Title says "Progression" (view mode) — NOT "Add" and NOT "Edit".
    expect(await screen.findByText('Progression')).toBeInTheDocument()
    expect(
      (screen.getByLabelText('Name') as HTMLInputElement).value,
    ).toBe('Existing Linear')
    // No Save button in view mode.
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('renders the direct edit route in edit mode with Save visible', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Direct Edit Linear',
      exerciseId: idValue(seed.exerciseBodyweight.id),
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5],
      },
    })

    await renderWithProviders(<App />, { db, route: `/progressions/${idValue(created.id)}/edit` })

    expect(await screen.findByRole('heading', { name: 'Edit Progression' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Direct Edit Linear')
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('enters edit mode from the pencil icon and returns to view on cancel', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Existing Linear',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    // Pencil icon's accessible name comes from title="Edit".
    const pencil = await screen.findByRole('button', { name: 'Edit' })
    await user.click(pencil)

    // Title becomes "Edit Progression"; Save + Cancel buttons appear.
    expect(await screen.findByText('Edit Progression')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    // Back to view mode.
    expect(await screen.findByText('Progression')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('resets edited form values back to persisted values when Cancel is clicked', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Original Name',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))

    // Mutate name and add an extra reps chip while in edit mode.
    const nameInput = await screen.findByLabelText('Name')
    await user.clear(nameInput)
    await user.type(nameInput, 'Throwaway Name')
    await addChip(user, /^reps$/i, 8)
    const repsGroup = await screen.findByRole('group', { name: /^reps$/i })
    expect(within(repsGroup).getByText('8')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    // Back in view mode — fields reflect persisted values, not the edits.
    expect(await screen.findByText('Progression')).toBeInTheDocument()
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Original Name')
    const repsGroupAfter = await screen.findByRole('group', { name: /^reps$/i })
    expect(within(repsGroupAfter).queryByText('8')).not.toBeInTheDocument()
    expect(within(repsGroupAfter).getByText('5')).toBeInTheDocument()

    // Re-enter edit mode — still the persisted values (no stale edit state).
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Original Name')
  })

  it('persists name changes when editing an existing progression', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Old Name',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.click(await screen.findByRole('button', { name: 'Edit' }))

    const nameInput = await screen.findByLabelText('Name')
    await user.clear(nameInput)
    await user.type(nameInput, 'New Name')

    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByText('Edit Progression')).not.toBeInTheDocument()
    })

    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseBodyweight.id as string,
    )
    expect(persisted).toHaveLength(1)
    expect(persisted[0]!.name).toBe('New Name')
    expect(persisted[0]!.id).toBe(created.id)
  })

  it('returning to the detail route after editing shows the updated cached progression detail', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Stale Detail',
      exerciseId: idValue(seed.exerciseBodyweight.id),
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5],
      },
    })

    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db, route: `/progressions/${idValue(created.id)}` },
    )

    expect(await screen.findByRole('heading', { name: 'Progression' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Stale Detail')

    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    const nameInput = await screen.findByLabelText('Name')
    await user.clear(nameInput)
    await user.type(nameInput, 'Fresh Detail')
    await addChip(user, /^reps$/i, 8)
    await user.click(await screen.findByRole('button', { name: /Unloaded, 3 sets, 8 reps/i }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('heading', { name: 'Pushup' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open' }))

    expect(await screen.findByRole('heading', { name: 'Progression' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Fresh Detail')
    expect(
      screen.getByRole('button', { name: /Unloaded, 3 sets, 8 reps/i }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('view mode renders sets/reps chips and selected cells as numbered steps from the saved progression', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Two Steps',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
          { sets: 3, quantifierValue: 8, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5, 8],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    // Sets / Reps chip lists reflect the saved volumeSets.
    const setsGroup = await screen.findByRole('group', { name: /^sets$/i })
    expect(within(setsGroup).getByText('3')).toBeInTheDocument()
    const repsGroup = await screen.findByRole('group', { name: /^reps$/i })
    expect(within(repsGroup).getByText('5')).toBeInTheDocument()
    expect(within(repsGroup).getByText('8')).toBeInTheDocument()

    // Both grid cells are selected; the steps are numbered in saved order.
    const cell5 = screen.getByRole('button', { name: /Unloaded, 3 sets, 5 reps/i })
    expect(cell5).toHaveAttribute('aria-pressed', 'true')
    expect(cell5).toHaveTextContent('1')
    const cell8 = screen.getByRole('button', { name: /Unloaded, 3 sets, 8 reps/i })
    expect(cell8).toHaveAttribute('aria-pressed', 'true')
    expect(cell8).toHaveTextContent('2')
  })

  it('view mode shows only the saved pieces as selected for non-combinable equipment', async () => {
    const { db, seed } = await seedFixtures()
    const piece16 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 16)!
    const created = await seed.service.createProgression({
      name: 'KB 16',
      exerciseId: seed.exerciseFixed.id as string,
      body: {
        kind: 'linear',
        volumeSets: [{
          sets: 3,
          quantifierValue: 5,
          resistanceSource: [{
            piece: {
              pieceId: piece16.id as string,
              resistance: piece16.resistance as number,
              totalQuantity: piece16.quantity as number,
            },
            quantityUsed: piece16.quantity as number,
          }],
        }],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    // In view mode, the selected piece's button is enabled; the unselected
    // one is disabled (and not interactive).
    const sel16 = await screen.findByRole('button', { name: '16kg' })
    expect(sel16).not.toBeDisabled()
    const sel12 = screen.getByRole('button', { name: '12kg' })
    expect(sel12).toBeDisabled()

    // The grid renders only the saved (16kg) row and its cell is selected.
    const cell = screen.getByRole('button', { name: /16kg, 3 sets, 5 reps/i })
    expect(cell).toHaveAttribute('aria-pressed', 'true')
    expect(cell).toHaveTextContent('1')
  })

  it('regression: when the detail route mounts directly, selected cells render for non-combinable equipment', async () => {
    // The detail route in ProgressionsSection mounts directly from navigation.
    // Bug: random per-call config IDs in deriveConfigsFromProgression
    // caused selectedCells to reference IDs that didn't match the rendered
    // configs, and the cell-filter effect wiped them out. The bodyweight case
    // uses the constant UNLOADED_CONFIG_ID so does not reproduce; non-combinable
    // equipment does.
    const { db, seed } = await seedFixtures()
    const piece16 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 16)!
    const created = await seed.service.createProgression({
      name: 'KB 16 mounted',
      exerciseId: seed.exerciseFixed.id as string,
      body: {
        kind: 'linear',
        volumeSets: [{
          sets: 3,
          quantifierValue: 5,
          resistanceSource: [{
            piece: {
              pieceId: piece16.id as string,
              resistance: piece16.resistance as number,
              totalQuantity: piece16.quantity as number,
            },
            quantityUsed: piece16.quantity as number,
          }],
        }],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    await renderWithProviders(
      <DirectRouteHarness progression={created} />,
      { db, route: `/progressions/${idValue(created.id)}` },
    )

    const cell = await screen.findByRole('button', { name: /16kg, 3 sets, 5 reps/i })
    expect(cell).toHaveAttribute('aria-pressed', 'true')
    expect(cell).toHaveTextContent('1')
  })

  it('view mode shows the saved resistanceSource as a config chip for combinable equipment', async () => {
    const { db, seed } = await seedFixtures()
    const piece5 = seed.equipmentCombinable.pieces.find(p => (p.resistance as number) === 5)!
    const created = await seed.service.createProgression({
      name: 'Combinable 10kg',
      exerciseId: seed.exerciseCombinable.id as string,
      body: {
        kind: 'linear',
        volumeSets: [{
          sets: 3,
          quantifierValue: 5,
          resistanceSource: [{
            piece: {
              pieceId: piece5.id as string,
              resistance: piece5.resistance as number,
              totalQuantity: piece5.quantity as number,
            },
            quantityUsed: 2,
          }],
        }],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseCombinable} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    // The "10kg" config chip is visible; in view mode there is no Remove
    // control on it (readOnly hides the close action).
    expect((await screen.findAllByText('10kg')).length).toBeGreaterThan(0)
    expect(
      screen.queryByRole('button', { name: /remove 10kg/i }),
    ).not.toBeInTheDocument()

    // The cell for that config is selected as step 1.
    const cell = screen.getByRole('button', { name: /10kg, 3 sets, 5 reps/i })
    expect(cell).toHaveAttribute('aria-pressed', 'true')
  })

  it('editing a progression: toggling a new cell on persists the additional volumeSet', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Grow',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [{ sets: 3, quantifierValue: 5, resistanceSource: [] }],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))

    // Add a new reps column (8) and select the (3 sets × 8 reps) cell.
    await addChip(user, /^reps$/i, 8)
    const newCell = await screen.findByRole('button', { name: /Unloaded, 3 sets, 8 reps/i })
    await user.click(newCell)

    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByText('Edit Progression')).not.toBeInTheDocument()
    })

    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseBodyweight.id as string,
    )
    expect(persisted).toHaveLength(1)
    expect(persisted[0]!.id).toBe(created.id)
    const body = persisted[0]!.body
    expect(body.kind).toBe('linear')
    if (body.kind !== 'linear') throw new Error('expected linear')
    const reps = body.volumeSets.map(v => v.quantifierValue as number).sort((a, b) => a - b)
    expect(reps).toEqual([5, 8])
  })

  it('editing non-combinable equipment: toggling on a new piece and its cell persists the new resistanceSource', async () => {
    const { db, seed } = await seedFixtures()
    const piece16 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 16)!
    const piece12 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 12)!
    const created = await seed.service.createProgression({
      name: 'KB grow',
      exerciseId: seed.exerciseFixed.id as string,
      body: {
        kind: 'linear',
        volumeSets: [{
          sets: 3,
          quantifierValue: 5,
          resistanceSource: [{
            piece: {
              pieceId: piece16.id as string,
              resistance: piece16.resistance as number,
              totalQuantity: piece16.quantity as number,
            },
            quantityUsed: piece16.quantity as number,
          }],
        }],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))

    // Toggle 12kg piece on → new config row appears in grid.
    await user.click(await screen.findByRole('button', { name: '12kg' }))

    // Select the (12kg × 3 sets × 5 reps) cell.
    const newCell = await screen.findByRole('button', { name: /12kg, 3 sets, 5 reps/i })
    await user.click(newCell)

    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByText('Edit Progression')).not.toBeInTheDocument()
    })

    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseFixed.id as string,
    )
    expect(persisted).toHaveLength(1)
    expect(persisted[0]!.id).toBe(created.id)
    const body = persisted[0]!.body
    if (body.kind !== 'linear') throw new Error('expected linear')
    const pieceIds = body.volumeSets
      .map(v => v.resistanceSource[0]?.piece.pieceId as string)
      .sort()
    expect(pieceIds).toEqual([piece12.id as string, piece16.id as string].sort())
  })

  it('deletes the progression and returns to exercise detail when confirmed', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'To Be Deleted',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.click(await screen.findByRole('button', { name: /delete progression/i }))

    // Confirm dialog appears with its own Delete button.
    const confirmDialog = await screen.findByRole('dialog', { name: /delete progression/i })
    await user.click(within(confirmDialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => {
      expect(screen.queryByText('Progression')).not.toBeInTheDocument()
    })

    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseBodyweight.id as string,
    )
    expect(persisted).toHaveLength(0)
  })

  it('keeps the progression when the delete confirm is cancelled', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Stay',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.click(await screen.findByRole('button', { name: /delete progression/i }))

    const confirmDialog = await screen.findByRole('dialog', { name: /delete progression/i })
    await user.click(within(confirmDialog).getByRole('button', { name: 'Cancel' }))

    // View route still open.
    expect(await screen.findByText('Progression')).toBeInTheDocument()

    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseBodyweight.id as string,
    )
    expect(persisted).toHaveLength(1)
  })

  it('returning to the detail route after deleting shows not found instead of stale cached detail', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Cached Delete',
      exerciseId: idValue(seed.exerciseBodyweight.id),
      body: {
        kind: 'linear',
        volumeSets: [
          { sets: 3, quantifierValue: 5, resistanceSource: [] },
        ],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const progressionId = idValue(created.id)
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db, route: `/progressions/${progressionId}` },
    )

    expect(await screen.findByRole('heading', { name: 'Progression' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Cached Delete')

    await user.click(await screen.findByRole('button', { name: /delete progression/i }))
    const confirmDialog = await screen.findByRole('dialog', { name: /delete progression/i })
    await user.click(within(confirmDialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByRole('heading', { name: 'Pushup' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open' }))

    const alert = await screen.findByRole('alert', undefined, { timeout: 10000 })
    expect(alert).toHaveTextContent(`progression ${progressionId} not found`)
    expect(screen.queryByDisplayValue('Cached Delete')).not.toBeInTheDocument()
  })

  it('surfaces an EntityNotFoundError as a readable Alert when save fails', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    // Fill the form so the Save button is enabled.
    await user.type(await screen.findByLabelText('Name'), 'Doomed')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    expect((await screen.findAllByText(/Unloaded/i)).length).toBeGreaterThan(0)
    const cells = findCellButtonsForRow(/^Unloaded, 3 sets,/i)
    await user.click(cells[0]!)

    // Delete the exercise out from under the builder. The builder already holds a
    // domain object reference, but the service will fail on save because the
    // referenced row no longer exists.
    await seed.service.deleteExercise(seed.exerciseBodyweight.id as string)

    await user.click(screen.getByRole('button', { name: 'Save' }))

    // EntityNotFoundError message contains the kind ("exercise") and id —
    // the Alert is the only red surface in the builder.
    const alert = await screen.findByRole('alert')
    expect(alert.textContent ?? '').toMatch(/exercise/i)
  })

  it('clears a save error alert when navigating to a different builder route', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteSwitchHarness
        firstExercise={seed.exerciseBodyweight}
        secondExercise={seed.exerciseFixed}
      />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open first' }))

    await user.type(await screen.findByLabelText('Name'), 'Doomed')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    expect((await screen.findAllByText(/Unloaded/i)).length).toBeGreaterThan(0)
    const cells = findCellButtonsForRow(/^Unloaded, 3 sets,/i)
    await user.click(cells[0]!)

    await seed.service.deleteExercise(idValue(seed.exerciseBodyweight.id))

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/exercise/i)

    await user.click(screen.getByRole('button', { name: 'Open second' }))

    expect(await screen.findByRole('heading', { name: 'Add Progression' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('clears a save error alert when only the builder route kind changes', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <KindSwitchHarness exercise={seed.exerciseFixed} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open heavy/light' }))

    await user.type(await screen.findByLabelText('Name'), 'Bad HL')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    await addChip(user, /^reps$/i, 8)
    await user.click(await screen.findByRole('button', { name: /^12kg, 3 sets, 5 reps,/i }))
    await user.click(await screen.findByRole('button', { name: /^16kg, 3 sets, 8 reps,/i }))

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/heavy\.resistance must exceed light\.resistance/i)

    await user.click(screen.getByRole('button', { name: 'Open linear' }))

    expect(await screen.findByRole('heading', { name: 'Add Progression' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  // ── Heavy/Light ───────────────────────────────────────────────────────────

  it('saves a heavy/light progression: tap heavy cell, then light cell, then Save', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} kind="heavyLight" />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    expect(await screen.findByText(/add heavy\/light progression/i)).toBeInTheDocument()

    await user.type(await screen.findByLabelText('Name'), 'HL A')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    await addChip(user, /^reps$/i, 10)

    // Heavy: 16kg × 3 sets × 5 reps (volume 240). Light: 12kg × 3 sets × 10 reps (volume 360).
    // heavy.resistance (16) > light.resistance (12) ✓
    // light.volume (360) > heavy.volume (240) ✓
    const heavyCell = await screen.findByRole('button', { name: /^16kg, 3 sets, 5 reps,/i })
    await user.click(heavyCell)

    // After first tap, cell announces "pending heavy".
    expect(
      await screen.findByRole('button', { name: /16kg, 3 sets, 5 reps,.*pending heavy/i }),
    ).toBeInTheDocument()
    // Save still disabled while pending half present.
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()

    const lightCell = await screen.findByRole('button', { name: /^12kg, 3 sets, 10 reps,/i })
    await user.click(lightCell)

    // Pair commits: heavy cell becomes "heavy step 1", light becomes "light step 1".
    expect(
      await screen.findByRole('button', { name: /16kg, 3 sets, 5 reps,.*heavy step 1/i }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: /12kg, 3 sets, 10 reps,.*light step 1/i }),
    ).toBeInTheDocument()
    expect(await screen.findByText(/1 step selected/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByText(/add heavy\/light progression/i)).not.toBeInTheDocument()
    })

    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseFixed.id as string,
    )
    expect(persisted).toHaveLength(1)
    expect(persisted[0]!.name).toBe('HL A')
    const body = persisted[0]!.body
    expect(body.kind).toBe('heavyLight')
    if (body.kind !== 'heavyLight') throw new Error('expected heavyLight')
    expect(body.volumeSets).toHaveLength(1)
    expect(body.volumeSets[0]!.heavy.quantifierValue as number).toBe(5)
    expect(body.volumeSets[0]!.light.quantifierValue as number).toBe(10)
  })

  it('re-tapping the pending heavy cell unsets it', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} kind="heavyLight" />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)

    const heavyCell = await screen.findByRole('button', { name: /^16kg, 3 sets, 5 reps,/i })
    await user.click(heavyCell)
    expect(
      await screen.findByRole('button', { name: /pending heavy/i }),
    ).toBeInTheDocument()

    // Re-tap the same cell → pending cleared.
    await user.click(await screen.findByRole('button', { name: /pending heavy/i }))
    expect(
      screen.queryByRole('button', { name: /pending heavy/i }),
    ).not.toBeInTheDocument()
  })

  it('clicking ✕ on a step list row removes that pair', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} kind="heavyLight" />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    await addChip(user, /^reps$/i, 10)

    await user.click(await screen.findByRole('button', { name: /^16kg, 3 sets, 5 reps,/i }))
    await user.click(await screen.findByRole('button', { name: /^12kg, 3 sets, 10 reps,/i }))

    expect(await screen.findByText(/1 step selected/i)).toBeInTheDocument()

    // Remove via step list ✕ button.
    await user.click(await screen.findByRole('button', { name: /remove step 1/i }))

    expect(screen.queryByRole('button', { name: /heavy step 1/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /light step 1/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/1 step selected/i)).not.toBeInTheDocument()
  })

  it('surfaces the HeavyLight invariant violation as an Alert when Save is attempted with an invalid pair', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} kind="heavyLight" />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'Bad HL')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    await addChip(user, /^reps$/i, 8)

    // Pick heavy=12kg (low) then light=16kg (high) → violates
    // heavy.resistance > light.resistance.
    await user.click(await screen.findByRole('button', { name: /^12kg, 3 sets, 5 reps,/i }))
    await user.click(await screen.findByRole('button', { name: /^16kg, 3 sets, 8 reps,/i }))

    expect(await screen.findByText(/1 step selected/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent ?? '').toMatch(/heavy\.resistance must exceed light\.resistance/i)

    // Persistence untouched.
    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseFixed.id as string,
    )
    expect(persisted).toHaveLength(0)
  })

  it('clears pendingHeavy when its backing sets chip is removed mid-edit', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} kind="heavyLight" />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)

    await user.click(await screen.findByRole('button', { name: /^16kg, 3 sets, 5 reps,/i }))
    expect(
      await screen.findByRole('button', { name: /pending heavy/i }),
    ).toBeInTheDocument()
    expect(await screen.findByText(/heavy half selected/i)).toBeInTheDocument()

    // Remove the "3" sets chip → the pendingHeavy cell id becomes invalid.
    const setsGroup = await screen.findByRole('group', { name: /^sets$/i })
    await user.click(within(setsGroup).getByRole('button', { name: 'Remove 3' }))

    expect(screen.queryByRole('button', { name: /pending heavy/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/heavy half selected/i)).not.toBeInTheDocument()
  })

  it('views an existing heavy/light progression on combinable equipment in view mode with H1/L1 labels', async () => {
    const { db, seed } = await seedFixtures()
    const piece10 = seed.equipmentCombinable.pieces.find(p => (p.resistance as number) === 10)!
    const piece5 = seed.equipmentCombinable.pieces.find(p => (p.resistance as number) === 5)!
    // Heavy: 10kg (1×10kg), sets 3, reps 4 → volume 120
    // Light:  5kg (1×5kg),  sets 3, reps 9 → volume 135
    // heavy.resistance 10 > light.resistance 5 ✓
    // light.volume 135 > heavy.volume 120 ✓
    const created = await seed.service.createProgression({
      name: 'HL Combinable',
      exerciseId: seed.exerciseCombinable.id as string,
      body: {
        kind: 'heavyLight',
        volumeSets: [{
          heavy: {
            sets: 3,
            quantifierValue: 4,
            resistanceSource: [{
              piece: {
                pieceId: piece10.id as string,
                resistance: piece10.resistance as number,
                totalQuantity: piece10.quantity as number,
              },
              quantityUsed: 1,
            }],
          },
          light: {
            sets: 3,
            quantifierValue: 9,
            resistanceSource: [{
              piece: {
                pieceId: piece5.id as string,
                resistance: piece5.resistance as number,
                totalQuantity: piece5.quantity as number,
              },
              quantityUsed: 1,
            }],
          },
        }],
        plannedSets: [3],
        plannedReps: [4, 9],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseCombinable} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    expect(await screen.findByText(/^Heavy\/Light Progression$/)).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: /10kg, 3 sets, 4 reps,.*heavy step 1/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /5kg, 3 sets, 9 reps,.*light step 1/i }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  // ── Cell reuse: same cell as heavy in one step and light in another ────────

  it('views an existing HL progression where a cell is reused across steps and shows multi-role badges', async () => {
    const { db, seed } = await seedFixtures()
    const piece10 = seed.equipmentCombinable.pieces.find(p => (p.resistance as number) === 10)!
    const piece5 = seed.equipmentCombinable.pieces.find(p => (p.resistance as number) === 5)!
    // Pair 1: heavy=10kg×3×5 (vol=150), light=5kg×3×11 (vol=165)  ✓
    // Pair 2: heavy=15kg×3×3 (vol=135), light=10kg×3×5 (vol=150)  ✓
    // Cell 10kg×3×5 is H1 and L2.
    const created = await seed.service.createProgression({
      name: 'HL Reuse',
      exerciseId: seed.exerciseCombinable.id as string,
      body: {
        kind: 'heavyLight',
        volumeSets: [
          {
            heavy: {
              sets: 3, quantifierValue: 5,
              resistanceSource: [{ piece: { pieceId: piece10.id as string, resistance: 10, totalQuantity: piece10.quantity as number }, quantityUsed: 1 }],
            },
            light: {
              sets: 3, quantifierValue: 11,
              resistanceSource: [{ piece: { pieceId: piece5.id as string, resistance: 5, totalQuantity: piece5.quantity as number }, quantityUsed: 1 }],
            },
          },
          {
            heavy: {
              sets: 3, quantifierValue: 3,
              resistanceSource: [
                { piece: { pieceId: piece10.id as string, resistance: 10, totalQuantity: piece10.quantity as number }, quantityUsed: 1 },
                { piece: { pieceId: piece5.id as string, resistance: 5, totalQuantity: piece5.quantity as number }, quantityUsed: 1 },
              ],
            },
            light: {
              sets: 3, quantifierValue: 5,
              resistanceSource: [{ piece: { pieceId: piece10.id as string, resistance: 10, totalQuantity: piece10.quantity as number }, quantityUsed: 1 }],
            },
          },
        ],
        plannedSets: [3],
        plannedReps: [3, 5, 11],
      },
    })

    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseCombinable} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    // The 10kg×3×5 cell appears as both H1 and L2 in the grid.
    expect(
      await screen.findByRole('button', { name: /10kg, 3 sets, 5 reps,.*heavy step 1.*light step 2/i }),
    ).toBeInTheDocument()

    // Step list shows both steps (view mode — no remove buttons).
    expect(await screen.findByText(/step 1/i)).toBeInTheDocument()
    expect(screen.getByText(/step 2/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /remove step/i })).not.toBeInTheDocument()
  })

  it('authors a new HL progression where the same cell is H1 and L2; saves and round-trips', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseCombinable} kind="heavyLight" />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'HL Reuse Authored')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 3)
    await addChip(user, /^reps$/i, 5)
    await addChip(user, /^reps$/i, 11)

    // Add configs: 5kg (1×5kg) and 10kg (1×10kg) via draft form.
    async function addCombinableConfig(pieceLabel: string, qty: number) {
      await user.click(await screen.findByRole('button', { name: /add configuration/i }))
      const draftHeader = await screen.findByText(/new configuration/i)
      const draftForm = draftHeader.closest('div') as HTMLElement
      const pieceRow = within(draftForm).getByText(pieceLabel).closest('div')!
      const input = within(pieceRow as HTMLElement).getByRole('textbox')
      await user.clear(input)
      await user.type(input, String(qty))
      await user.click(within(draftForm).getByRole('button', { name: 'Add' }))
    }

    await addCombinableConfig('5kg', 1)  // 5kg config
    await addCombinableConfig('10kg', 1) // 10kg config

    // Also need a 15kg config (1×10kg + 1×5kg) for step 2 heavy.
    await user.click(await screen.findByRole('button', { name: /add configuration/i }))
    const draftHeader = await screen.findByText(/new configuration/i)
    const draftForm = draftHeader.closest('div') as HTMLElement
    const tenRow = within(draftForm).getByText('10kg').closest('div')!
    await user.clear(within(tenRow as HTMLElement).getByRole('textbox'))
    await user.type(within(tenRow as HTMLElement).getByRole('textbox'), '1')
    const fiveRow = within(draftForm).getByText('5kg').closest('div')!
    await user.clear(within(fiveRow as HTMLElement).getByRole('textbox'))
    await user.type(within(fiveRow as HTMLElement).getByRole('textbox'), '1')
    await user.click(within(draftForm).getByRole('button', { name: 'Add' }))

    // Step 1: heavy=10kg×3×5, light=5kg×3×11
    await user.click(await screen.findByRole('button', { name: /^10kg, 3 sets, 5 reps,/i }))
    await user.click(await screen.findByRole('button', { name: /^5kg, 3 sets, 11 reps,/i }))

    // Step 2: heavy=15kg×3×3, light=10kg×3×5 (same cell as H1)
    await user.click(await screen.findByRole('button', { name: /^15kg, 3 sets, 3 reps,/i }))
    await user.click(await screen.findByRole('button', { name: /10kg, 3 sets, 5 reps,.*heavy step 1/i }))

    expect(await screen.findByText(/2 steps selected/i)).toBeInTheDocument()

    // The 10kg×3×5 cell now shows both H1 and L2.
    expect(
      await screen.findByRole('button', { name: /10kg, 3 sets, 5 reps,.*heavy step 1.*light step 2/i }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByText(/add heavy\/light progression/i)).not.toBeInTheDocument()
    })

    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseCombinable.id as string,
    )
    expect(persisted).toHaveLength(1)
    const body = persisted[0]!.body
    expect(body.kind).toBe('heavyLight')
    if (body.kind !== 'heavyLight') throw new Error('expected heavyLight')
    expect(body.volumeSets).toHaveLength(2)
    // Both pairs reference the 10kg piece — step 1 heavy and step 2 light.
    const step1HeavyPieceId = body.volumeSets[0]!.heavy.resistanceSource[0]?.piece.pieceId
    const step2LightPieceId = body.volumeSets[1]!.light.resistanceSource[0]?.piece.pieceId
    expect(step1HeavyPieceId).toBe(step2LightPieceId)
  })

  // ── Bug 1 regression: plannedSets/plannedReps survive save+reload ────────
  it('preserves the full set/rep axes the user authored when returning to a saved progression', async () => {
    // Author a grid with setsValues=[3,5,8] and repValues=[5,8], but only
    // select one cell. Before the fix, route re-entry derived axes from the saved
    // volumeSets and the unselected axes vanished.
    const { db, seed } = await seedFixtures()
    const { user, unmount } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'Wide Axes')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^sets$/i, 5)
    await addChip(user, /^sets$/i, 8)
    await addChip(user, /^reps$/i, 5)
    await addChip(user, /^reps$/i, 8)

    // Select exactly one cell — the other 5 are intentionally left empty.
    const cells = findCellButtonsForRow(/^Unloaded, 3 sets, 5 reps/i)
    await user.click(cells[0]!)
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByText('Add Progression')).not.toBeInTheDocument()
    })

    // Reload the persisted progression and return to the route with it.
    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseBodyweight.id as string,
    )
    const created = persisted[0]!

    // Tear the first tree down so the second render starts clean.
    unmount()
    const { user: user2 } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user2.click(screen.getByRole('button', { name: 'Open' }))

    // All three sets chips and both reps chips appear, including the unused ones.
    const setsGroup = await screen.findByRole('group', { name: /^sets$/i })
    expect(within(setsGroup).getByText('3')).toBeInTheDocument()
    expect(within(setsGroup).getByText('5')).toBeInTheDocument()
    expect(within(setsGroup).getByText('8')).toBeInTheDocument()
    const repsGroup = await screen.findByRole('group', { name: /^reps$/i })
    expect(within(repsGroup).getByText('5')).toBeInTheDocument()
    expect(within(repsGroup).getByText('8')).toBeInTheDocument()

    // 3 rows × 2 cols = 6 grid cells should render even though 5 are empty.
    const allCells = screen.getAllByRole('button').filter(b =>
      /^Unloaded, \d sets, \d reps/i.test(b.getAttribute('aria-label') ?? ''),
    )
    expect(allCells.length).toBe(6)
    // Exactly one is selected (the (3, 5) cell).
    const selected = allCells.filter(b => b.getAttribute('aria-pressed') === 'true')
    expect(selected).toHaveLength(1)
    expect(selected[0]!.getAttribute('aria-label')).toMatch(/3 sets, 5 reps/i)
  })

  // ── Bug 2 regression: sort order persists in its own table ───────────────
  it('persists sort-order changes and restores them on the next route visit', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Sortable',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [{ sets: 3, quantifierValue: 5, resistanceSource: [] }],
        plannedSets: [3],
        plannedReps: [5],
      },
    })

    // First mount: visit the route, flip Resistance from asc → desc.
    const { user, unmount } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))
    // Resistance row is the first in default order. Enter edit so the
    // direction toggle is enabled.
    await user.click(await screen.findByRole('button', { name: 'Edit' }))

    const sortFieldset = await screen.findByRole('group', {
      name: /row \/ column sort priority/i,
    })
    // Scope to the Resistance row — every row has an "Ascending" toggle by default.
    const resistanceRow = within(sortFieldset).getByText('Resistance').parentElement as HTMLElement
    const ascToggle = within(resistanceRow).getByRole('button', { name: /ascending/i })
    await user.click(ascToggle)
    // After the flip the toggle title becomes "Descending (click to flip)".
    expect(
      await within(resistanceRow).findByRole('button', { name: /descending/i }),
    ).toBeInTheDocument()

    // Tear down the entire tree to force a fresh query cache + remount.
    unmount()

    const { user: user2 } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user2.click(await screen.findByRole('button', { name: 'Open' }))

    // After returning, the Resistance row still shows the descending toggle.
    const sortFieldset2 = await screen.findByRole('group', {
      name: /row \/ column sort priority/i,
    })
    const resistanceRow2 = within(sortFieldset2).getByText('Resistance').parentElement as HTMLElement
    expect(
      await within(resistanceRow2).findByRole('button', { name: /descending/i }),
    ).toBeInTheDocument()
  })

  // ── Bug regression: sort order chosen during create is persisted ─────────
  it('persists sort-order chosen during create and restores it on the next route visit', async () => {
    // Author a new progression, flip Resistance direction asc → desc BEFORE
    // saving, then save. Return to the persisted progression; the descending
    // choice must survive.
    const { db, seed } = await seedFixtures()
    const { user, unmount } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'Create Sort')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    const cells = findCellButtonsForRow(/^Unloaded, 3 sets, 5 reps/i)
    await user.click(cells[0]!)

    // Flip Resistance direction before saving.
    const sortFieldset = await screen.findByRole('group', {
      name: /row \/ column sort priority/i,
    })
    const resistanceRow = within(sortFieldset).getByText('Resistance').parentElement as HTMLElement
    await user.click(within(resistanceRow).getByRole('button', { name: /ascending/i }))
    expect(
      await within(resistanceRow).findByRole('button', { name: /descending/i }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(screen.queryByText('Add Progression')).not.toBeInTheDocument()
    })

    const persisted = await seed.service.listProgressionsByExercise(
      seed.exerciseBodyweight.id as string,
    )
    expect(persisted).toHaveLength(1)
    const created = persisted[0]!

    unmount()
    const { user: user2 } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user2.click(await screen.findByRole('button', { name: 'Open' }))

    const sortFieldset2 = await screen.findByRole('group', {
      name: /row \/ column sort priority/i,
    })
    const resistanceRow2 = within(sortFieldset2).getByText('Resistance').parentElement as HTMLElement
    expect(
      await within(resistanceRow2).findByRole('button', { name: /descending/i }),
    ).toBeInTheDocument()
  })

  it('views an existing heavy/light progression in view mode with H1/L1 step labels', async () => {
    const { db, seed } = await seedFixtures()
    const piece16 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 16)!
    const piece12 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 12)!
    const created = await seed.service.createProgression({
      name: 'HL Existing',
      exerciseId: seed.exerciseFixed.id as string,
      body: {
        kind: 'heavyLight',
        volumeSets: [{
          heavy: {
            sets: 3,
            quantifierValue: 5,
            resistanceSource: [{
              piece: {
                pieceId: piece16.id as string,
                resistance: piece16.resistance as number,
                totalQuantity: piece16.quantity as number,
              },
              quantityUsed: piece16.quantity as number,
            }],
          },
          light: {
            sets: 3,
            quantifierValue: 10,
            resistanceSource: [{
              piece: {
                pieceId: piece12.id as string,
                resistance: piece12.resistance as number,
                totalQuantity: piece12.quantity as number,
              },
              quantityUsed: piece12.quantity as number,
            }],
          },
        }],
        plannedSets: [3],
        plannedReps: [5, 10],
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    // Title reflects HL kind in view mode.
    expect(await screen.findByText(/^Heavy\/Light Progression$/)).toBeInTheDocument()

    // Both halves of the pair render with their step labels.
    expect(
      await screen.findByRole('button', { name: /16kg, 3 sets, 5 reps,.*heavy step 1/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /12kg, 3 sets, 10 reps,.*light step 1/i }),
    ).toBeInTheDocument()
    // View mode: no Save button.
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  // ── Rest ranges ───────────────────────────────────────────────────────────

  it('adds, sets all, removes, and persists linear rest between sets', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'Linear Rest')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    await user.click((await screen.findAllByRole('button', { name: /^Unloaded, 3 sets, 5 reps/i }))[0]!)

    await user.click(screen.getByRole('button', { name: 'Add rest between sets' }))
    await user.type(screen.getByLabelText('Rest Default'), '90')
    await user.click(screen.getByRole('button', { name: 'Rest Set all from default' }))
    expect(screen.getByLabelText('Rest Min')).toHaveValue('90')
    expect(screen.getByLabelText('Rest Max')).toHaveValue('90')

    await user.click(screen.getByRole('button', { name: 'Remove rest between sets' }))
    expect(screen.queryByLabelText('Rest Min')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add rest between sets' }))
    await user.type(screen.getByLabelText('Rest Min'), '60')
    await user.type(screen.getByLabelText('Rest Default'), '90')
    await user.type(screen.getByLabelText('Rest Max'), '120')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByText('Add Progression')).not.toBeInTheDocument()
    })
    const persisted = await seed.service.listProgressionsByExercise(seed.exerciseBodyweight.id as string)
    const body = persisted[0]!.body
    if (body.kind !== 'linear') throw new Error('expected linear')
    expect(body.restBetweenSets).toEqual({ minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 })
  })

  it('disables Save and shows an inline error while revealed linear rest is invalid', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'Invalid Rest')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    await user.click((await screen.findAllByRole('button', { name: /^Unloaded, 3 sets, 5 reps/i }))[0]!)
    await user.click(screen.getByRole('button', { name: 'Add rest between sets' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Min must be a positive integer')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('restores saved linear rest on route re-entry', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Linear Rest Route Return',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [{ sets: 3, quantifierValue: 5, resistanceSource: [] }],
        plannedSets: [3],
        plannedReps: [5],
        restBetweenSets: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 },
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    expect(await screen.findByLabelText('Rest Min')).toHaveValue('60')
    expect(screen.getByLabelText('Rest Default')).toHaveValue('90')
    expect(screen.getByLabelText('Rest Max')).toHaveValue('120')
  })

  it('restores persisted linear rest after Cancel and after navigating away and back', async () => {
    const { db, seed } = await seedFixtures()
    const created = await seed.service.createProgression({
      name: 'Linear Rest Reset',
      exerciseId: seed.exerciseBodyweight.id as string,
      body: {
        kind: 'linear',
        volumeSets: [{ sets: 3, quantifierValue: 5, resistanceSource: [] }],
        plannedSets: [3],
        plannedReps: [5],
        restBetweenSets: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 },
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseBodyweight} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))

    await user.clear(screen.getByLabelText('Rest Default'))
    await user.type(screen.getByLabelText('Rest Default'), '75')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Rest Default')).toHaveValue('90')

    await user.clear(screen.getByLabelText('Rest Max'))
    await user.type(screen.getByLabelText('Rest Max'), '150')
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Open' }))
    expect(await screen.findByLabelText('Rest Min')).toHaveValue('60')
    expect(screen.getByLabelText('Rest Default')).toHaveValue('90')
    expect(screen.getByLabelText('Rest Max')).toHaveValue('120')
  })

  it('adds heavy/light overrides by copying shared rest and removes overrides independently', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} kind="heavyLight" />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.click(screen.getByRole('button', { name: 'Add rest between sets' }))
    await user.type(screen.getByLabelText('Shared rest Min'), '60')
    await user.type(screen.getByLabelText('Shared rest Default'), '90')
    await user.type(screen.getByLabelText('Shared rest Max'), '120')
    await user.click(screen.getByRole('button', { name: 'Add Heavy override' }))

    expect(screen.getByLabelText('Heavy override Min')).toHaveValue('60')
    expect(screen.getByLabelText('Heavy override Default')).toHaveValue('90')
    expect(screen.getByLabelText('Heavy override Max')).toHaveValue('120')

    await user.click(screen.getByRole('button', { name: 'Add Light override' }))
    expect(screen.getByLabelText('Light override Default')).toHaveValue('90')
    await user.click(screen.getByRole('button', { name: 'Remove Heavy override' }))
    expect(screen.queryByLabelText('Heavy override Min')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Light override Min')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove rest between sets' }))
    expect(screen.queryByLabelText('Shared rest Min')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Light override Min')).not.toBeInTheDocument()
  })

  it('persists heavy/light shared rest and overrides as numeric ranges', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} kind="heavyLight" />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'HL Rest')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    await addChip(user, /^reps$/i, 10)
    await user.click(await screen.findByRole('button', { name: /^16kg, 3 sets, 5 reps,/i }))
    await user.click(await screen.findByRole('button', { name: /^12kg, 3 sets, 10 reps,/i }))

    await user.click(screen.getByRole('button', { name: 'Add rest between sets' }))
    await user.type(screen.getByLabelText('Shared rest Min'), '60')
    await user.type(screen.getByLabelText('Shared rest Default'), '90')
    await user.type(screen.getByLabelText('Shared rest Max'), '120')
    await user.click(screen.getByRole('button', { name: 'Add Heavy override' }))
    await user.clear(screen.getByLabelText('Heavy override Default'))
    await user.type(screen.getByLabelText('Heavy override Default'), '120')
    await user.clear(screen.getByLabelText('Heavy override Max'))
    await user.type(screen.getByLabelText('Heavy override Max'), '150')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByText(/add heavy\/light progression/i)).not.toBeInTheDocument()
    })
    const persisted = await seed.service.listProgressionsByExercise(seed.exerciseFixed.id as string)
    const body = persisted[0]!.body
    if (body.kind !== 'heavyLight') throw new Error('expected heavyLight')
    expect(body.restBetweenSets).toEqual({
      shared: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 },
      heavy: { minSeconds: 60, defaultSeconds: 120, maxSeconds: 150 },
    })
  })

  it('disables Save and shows an inline error while a heavy/light override ordering is invalid', async () => {
    const { db, seed } = await seedFixtures()
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} kind="heavyLight" />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    await user.type(await screen.findByLabelText('Name'), 'Invalid HL Rest')
    await addChip(user, /^sets$/i, 3)
    await addChip(user, /^reps$/i, 5)
    await addChip(user, /^reps$/i, 10)
    await user.click(await screen.findByRole('button', { name: /^16kg, 3 sets, 5 reps,/i }))
    await user.click(await screen.findByRole('button', { name: /^12kg, 3 sets, 10 reps,/i }))
    await user.click(screen.getByRole('button', { name: 'Add rest between sets' }))
    await user.type(screen.getByLabelText('Shared rest Min'), '60')
    await user.type(screen.getByLabelText('Shared rest Default'), '90')
    await user.type(screen.getByLabelText('Shared rest Max'), '120')
    await user.click(screen.getByRole('button', { name: 'Add Heavy override' }))
    await user.clear(screen.getByLabelText('Heavy override Min'))
    await user.type(screen.getByLabelText('Heavy override Min'), '100')

    expect(await screen.findByRole('alert')).toHaveTextContent('Min must be less than or equal to default')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('restores saved heavy/light shared rest and overrides on route re-entry', async () => {
    const { db, seed } = await seedFixtures()
    const piece16 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 16)!
    const piece12 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 12)!
    const created = await seed.service.createProgression({
      name: 'HL Rest Route Return',
      exerciseId: seed.exerciseFixed.id as string,
      body: {
        kind: 'heavyLight',
        volumeSets: [{
          heavy: {
            sets: 3, quantifierValue: 5,
            resistanceSource: [{ piece: { pieceId: piece16.id as string, resistance: 16, totalQuantity: 1 }, quantityUsed: 1 }],
          },
          light: {
            sets: 3, quantifierValue: 10,
            resistanceSource: [{ piece: { pieceId: piece12.id as string, resistance: 12, totalQuantity: 1 }, quantityUsed: 1 }],
          },
        }],
        plannedSets: [3],
        plannedReps: [5, 10],
        restBetweenSets: {
          shared: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 },
          heavy: { minSeconds: 90, defaultSeconds: 120, maxSeconds: 150 },
        },
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))

    expect(await screen.findByLabelText('Shared rest Default')).toHaveValue('90')
    expect(screen.getByLabelText('Heavy override Default')).toHaveValue('120')
    expect(screen.queryByLabelText('Light override Default')).not.toBeInTheDocument()
  })

  it('restores persisted heavy/light rest after Cancel and after navigating away and back', async () => {
    const { db, seed } = await seedFixtures()
    const piece16 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 16)!
    const piece12 = seed.equipmentFixed.pieces.find(p => (p.resistance as number) === 12)!
    const created = await seed.service.createProgression({
      name: 'HL Rest Reset',
      exerciseId: seed.exerciseFixed.id as string,
      body: {
        kind: 'heavyLight',
        volumeSets: [{
          heavy: {
            sets: 3, quantifierValue: 5,
            resistanceSource: [{ piece: { pieceId: piece16.id as string, resistance: 16, totalQuantity: 1 }, quantityUsed: 1 }],
          },
          light: {
            sets: 3, quantifierValue: 10,
            resistanceSource: [{ piece: { pieceId: piece12.id as string, resistance: 12, totalQuantity: 1 }, quantityUsed: 1 }],
          },
        }],
        plannedSets: [3],
        plannedReps: [5, 10],
        restBetweenSets: {
          shared: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 },
          heavy: { minSeconds: 90, defaultSeconds: 120, maxSeconds: 150 },
        },
      },
    })
    const { user } = await renderWithProviders(
      <RouteHarness exercise={seed.exerciseFixed} progression={created} />,
      { db },
    )
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))

    await user.clear(screen.getByLabelText('Shared rest Default'))
    await user.type(screen.getByLabelText('Shared rest Default'), '75')
    await user.clear(screen.getByLabelText('Heavy override Default'))
    await user.type(screen.getByLabelText('Heavy override Default'), '135')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Shared rest Default')).toHaveValue('90')
    expect(screen.getByLabelText('Heavy override Default')).toHaveValue('120')

    await user.clear(screen.getByLabelText('Shared rest Max'))
    await user.type(screen.getByLabelText('Shared rest Max'), '180')
    await user.clear(screen.getByLabelText('Heavy override Max'))
    await user.type(screen.getByLabelText('Heavy override Max'), '180')
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Open' }))
    expect(await screen.findByLabelText('Shared rest Min')).toHaveValue('60')
    expect(screen.getByLabelText('Shared rest Default')).toHaveValue('90')
    expect(screen.getByLabelText('Shared rest Max')).toHaveValue('120')
    expect(screen.getByLabelText('Heavy override Min')).toHaveValue('90')
    expect(screen.getByLabelText('Heavy override Default')).toHaveValue('120')
    expect(screen.getByLabelText('Heavy override Max')).toHaveValue('150')
  })
})
