/**
 * Behaviors covered (one `it` per bullet, in order):
 *
 *  - Empty: when `exercise` is null, no modal is rendered.
 *  - Happy path: when Delete is confirmed, the exercise is removed and onClose is called.
 *  - Navigation: when Cancel is clicked, onClose is called and the exercise still exists.
 *  - Display: the prompt names the exercise being deleted.
 *  - Cross-screen invariant: when an exercise is deleted from the detail page, the row disappears from the list.
 */

import { describe, it, expect } from 'vitest'
import { Button } from '@mantine/core'
import { screen, within, waitFor } from '@testing-library/react'
import { useNavigate } from 'react-router-dom'
import { DeleteExerciseModal } from '../DeleteExerciseModal'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { DefinitionsService } from '../../../../app'
import { type ExerciseDef, type ProgressionDef } from '../../../../domain'
import { makeTestDb } from '../../../../persistence/testing'
import { App } from '../../../App'
import { idValue } from '../../../boundaries/domainValues'

async function seedExercise(
  db: Awaited<ReturnType<typeof makeTestDb>>,
  name = 'Hip Thrust',
): Promise<ExerciseDef> {
  const service = new DefinitionsService(db)
  return service.createExercise({
    name,
    quantifierType: 'reps',
    equipmentId: null,
  })
}

async function seedExerciseWithProgression(
  db: Awaited<ReturnType<typeof makeTestDb>>,
): Promise<{ exercise: ExerciseDef; progression: ProgressionDef }> {
  const service = new DefinitionsService(db)
  const exercise = await service.createExercise({
    name: 'Cascade Parent',
    quantifierType: 'reps',
    equipmentId: null,
  })
  const progression = await service.createProgression({
    name: 'Stale Cached Progression',
    exerciseId: idValue(exercise.id),
    body: {
      kind: 'linear',
      volumeSets: [{ sets: 3, quantifierValue: 5, resistanceSource: [] }],
      plannedSets: [3],
      plannedReps: [5],
    },
  })

  return { exercise, progression }
}

function ExerciseDeleteCacheHarness({
  exerciseId,
  progressionId,
}: {
  exerciseId: string
  progressionId: string
}) {
  const navigate = useNavigate()
  return (
    <>
      <Button onClick={() => navigate(`/exercises/${exerciseId}`)}>Open exercise</Button>
      <Button onClick={() => navigate(`/progressions/${progressionId}`)}>Reopen progression</Button>
      <App />
    </>
  )
}

describe('DeleteExerciseModal', () => {
  it('renders nothing when exercise is null', async () => {
    await renderWithProviders(
      <DeleteExerciseModal exercise={null} onClose={() => {}} />,
    )
    expect(screen.queryByRole('heading', { name: /delete exercise/i })).not.toBeInTheDocument()
  })

  it('deletes the exercise and calls onClose when Delete is confirmed', async () => {
    const db = await makeTestDb()
    const exercise = await seedExercise(db, 'To Be Deleted')

    let closed = false
    const { user } = await renderWithProviders(
      <DeleteExerciseModal exercise={exercise} onClose={() => { closed = true }} />,
      { db },
    )

    const dialog = (await screen.findByRole('heading', { name: /delete exercise/i }))
      .closest('[role="dialog"]') as HTMLElement
    await user.click(within(dialog).getByRole('button', { name: /^delete$/i }))

    await waitFor(() => expect(closed).toBe(true))

    const list = await new DefinitionsService(db).listExercises()
    expect(list.find(e => e.id === exercise.id)).toBeUndefined()
  })

  it('calls onClose without deleting when Cancel is clicked', async () => {
    const db = await makeTestDb()
    const exercise = await seedExercise(db, 'Keep Me')

    let closed = false
    const { user } = await renderWithProviders(
      <DeleteExerciseModal exercise={exercise} onClose={() => { closed = true }} />,
      { db },
    )

    const dialog = (await screen.findByRole('heading', { name: /delete exercise/i }))
      .closest('[role="dialog"]') as HTMLElement
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }))

    expect(closed).toBe(true)
    const list = await new DefinitionsService(db).listExercises()
    expect(list.find(e => e.id === exercise.id)).toBeDefined()
  })

  it('shows the exercise name in the confirmation prompt', async () => {
    const db = await makeTestDb()
    const exercise = await seedExercise(db, 'Named Move')

    await renderWithProviders(
      <DeleteExerciseModal exercise={exercise} onClose={() => {}} />,
      { db },
    )

    const dialog = (await screen.findByRole('heading', { name: /delete exercise/i }))
      .closest('[role="dialog"]') as HTMLElement
    expect(within(dialog).getByText('Named Move')).toBeInTheDocument()
  })

  it('removes the deleted exercise from the list page after confirmation from detail', async () => {
    const db = await makeTestDb()
    const exercise = await seedExercise(db, 'Disappearing Move')

    const { user } = await renderWithProviders(<App />, {
      db,
      route: `/exercises/${idValue(exercise.id)}`,
    })

    await user.click(await screen.findByRole('button', { name: /exercise actions/i }))
    await user.click(await screen.findByRole('menuitem', { name: /^delete$/i }))

    // Now in delete modal — confirm.
    const heading = await screen.findByRole('heading', { name: /delete exercise/i })
    const dialog = heading.closest('[role="dialog"]') as HTMLElement
    await user.click(within(dialog).getByRole('button', { name: /^delete$/i }))

    await waitFor(() => {
      expect(screen.queryByText('Disappearing Move')).not.toBeInTheDocument()
    })
    expect(await screen.findByText(/no exercises yet/i)).toBeInTheDocument()
  })

  it('evicts cached progression detail routes when deleting the owning exercise', async () => {
    const db = await makeTestDb()
    const { exercise, progression } = await seedExerciseWithProgression(db)
    const exerciseId = idValue(exercise.id)
    const progressionId = idValue(progression.id)

    const { user } = await renderWithProviders(
      <ExerciseDeleteCacheHarness
        exerciseId={exerciseId}
        progressionId={progressionId}
      />,
      { db, route: `/progressions/${progressionId}` },
    )

    expect(await screen.findByRole('heading', { name: 'Progression' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Stale Cached Progression')

    await user.click(screen.getByRole('button', { name: 'Open exercise' }))
    await user.click(await screen.findByRole('button', { name: /exercise actions/i }))
    await user.click(await screen.findByRole('menuitem', { name: /^delete$/i }))
    const dialog = await screen.findByRole('dialog', { name: /delete exercise/i })
    await user.click(within(dialog).getByRole('button', { name: /^delete$/i }))

    expect(await screen.findByText(/no exercises yet/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reopen progression' }))

    const alert = await screen.findByRole('alert', undefined, { timeout: 10000 })
    expect(alert).toHaveTextContent(`progression ${progressionId} not found`)
    expect(screen.queryByDisplayValue('Stale Cached Progression')).not.toBeInTheDocument()
  })
})
