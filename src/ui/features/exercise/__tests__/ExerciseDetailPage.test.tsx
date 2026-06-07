// ExerciseDetailPage behavior inventory
//
// - detail route renders tracked-by, equipment relationship, and combine-resistance state
// - Edit action navigates to /exercises/:id/edit
// - Delete action opens confirmation modal
// - Add Linear progression action navigates to /exercises/:id/progressions/new?kind=linear
// - tapping an existing progression navigates to /progressions/:id
// - regression: editing equipment refreshes cached exercise detail equipment relationship
// - regression: deleted exercise detail cache is evicted before revisiting the deleted route
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import { Button } from '@mantine/core'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { makeTestDb } from '../../../../persistence/testing'
import { DefinitionsService } from '../../../../app'
import { App } from '../../../App'
import { idValue, numericValue } from '../../../boundaries/domainValues'
import type { EquipmentDef, ExerciseDef } from '../../../../domain'
import { useDeleteExercise } from '../useDeleteExercise'
import { exerciseKeys } from '../exerciseKeys'

async function seedExerciseDetail(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const service = new DefinitionsService(db)
  const equipment = await service.createEquipment({
    name: 'Plates',
    isCombinable: true,
    unit: 'kg',
    pieces: [{ resistance: 2.5, quantity: 4, position: 0 }],
  })
  const exercise = await service.createExercise({
    name: 'Bench Press',
    description: 'pause reps',
    quantifierType: 'reps',
    equipmentId: idValue(equipment.id),
    shouldCombineResistance: true,
  })
  return { equipment, exercise }
}

function EquipmentInvalidationHarness({
  equipment,
  exercise,
}: {
  equipment: EquipmentDef
  exercise: ExerciseDef
}) {
  const navigate = useNavigate()
  return (
    <>
      <Button onClick={() => navigate(`/exercises/${idValue(exercise.id)}`)}>Open exercise</Button>
      <Button onClick={() => navigate(`/equipments/${idValue(equipment.id)}/edit`)}>Edit equipment</Button>
      <App />
    </>
  )
}

function ExerciseRevisitHarness({ exercise }: { exercise: ExerciseDef }) {
  const navigate = useNavigate()
  const deleteExercise = useDeleteExercise()
  const queryClient = useQueryClient()
  const id = idValue(exercise.id)
  const cachedDetail = queryClient.getQueryData<ExerciseDef | null>(exerciseKeys.detail(id))

  return (
    <>
      <Button onClick={() => navigate('/exercises')}>Open exercise list</Button>
      <Button onClick={() => deleteExercise.mutate(id)}>Delete cached exercise</Button>
      <Button onClick={() => navigate(`/exercises/${id}`)}>Open deleted exercise</Button>
      {deleteExercise.isSuccess && <span>Exercise deleted</span>}
      <span>Exercise detail cache: {cachedDetail ? 'cached' : 'missing'}</span>
      <App />
    </>
  )
}

describe('ExerciseDetailPage', () => {
  it('renders tracked-by, equipment relationship, and combine-resistance state', async () => {
    const db = await makeTestDb()
    const { exercise } = await seedExerciseDetail(db)

    await renderWithProviders(<App />, { db, route: `/exercises/${idValue(exercise.id)}` })

    expect(await screen.findByRole('heading', { name: 'Bench Press' })).toBeInTheDocument()
    expect(screen.getByText('pause reps')).toBeInTheDocument()
    expect(screen.getByText('Tracked by')).toBeInTheDocument()
    expect(screen.getAllByText('Equipment').length).toBeGreaterThan(0)
    expect(screen.getByText('Combine resistance')).toBeInTheDocument()
    expect(screen.getByText('reps')).toBeInTheDocument()
    expect(screen.getByText('Plates')).toBeInTheDocument()
    expect(screen.getByText(/yes/i)).toBeInTheDocument()
  })

  it('navigates to edit route from the Edit action', async () => {
    const db = await makeTestDb()
    const { exercise } = await seedExerciseDetail(db)
    const { user } = await renderWithProviders(<App />, { db, route: `/exercises/${idValue(exercise.id)}` })

    await user.click(await screen.findByRole('button', { name: /exercise actions/i }))
    await user.click(await screen.findByRole('menuitem', { name: /edit/i }))

    expect(await screen.findByRole('heading', { name: /edit exercise/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/name/i)).toHaveValue('Bench Press')
  })

  it('opens confirmation modal from the Delete action', async () => {
    const db = await makeTestDb()
    const { exercise } = await seedExerciseDetail(db)
    const { user } = await renderWithProviders(<App />, { db, route: `/exercises/${idValue(exercise.id)}` })

    await user.click(await screen.findByRole('button', { name: /exercise actions/i }))
    await user.click(await screen.findByRole('menuitem', { name: /delete/i }))

    const dialog = await screen.findByRole('dialog', { name: /delete exercise/i })
    expect(within(dialog).getByText(/bench press/i)).toBeInTheDocument()
  })

  it('navigates to the builder route from Add Linear progression', async () => {
    const db = await makeTestDb()
    const { exercise } = await seedExerciseDetail(db)
    const { user } = await renderWithProviders(<App />, { db, route: `/exercises/${idValue(exercise.id)}` })

    await user.click(await screen.findByRole('button', { name: /^add$/i }))
    await user.click(await screen.findByRole('menuitem', { name: /linear/i }))

    expect(await screen.findByRole('heading', { name: 'Add Progression' })).toBeInTheDocument()
    expect(screen.getByText('Bench Press')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('navigates to the progression detail route when an existing progression is tapped', async () => {
    const db = await makeTestDb()
    const service = new DefinitionsService(db)
    const { exercise } = await seedExerciseDetail(db)
    if (!exercise.equipment) throw new Error('expected seeded equipment')
    const piece = exercise.equipment.pieces[0]!
    await service.createProgression({
      name: 'Bench Linear',
      exerciseId: idValue(exercise.id),
      body: {
        kind: 'linear',
        volumeSets: [{
          sets: 3,
          quantifierValue: 5,
          resistanceSource: [{
            piece: {
              pieceId: idValue(piece.id),
              resistance: numericValue(piece.resistance),
              totalQuantity: numericValue(piece.quantity),
            },
            quantityUsed: 1,
          }],
        }],
        plannedSets: [3],
        plannedReps: [5],
      },
    })
    const { user } = await renderWithProviders(<App />, { db, route: `/exercises/${idValue(exercise.id)}` })

    await user.click(await screen.findByText('Bench Linear'))

    expect(await screen.findByRole('heading', { name: 'Progression' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Bench Linear')
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('refreshes cached equipment relationship after editing equipment', async () => {
    const db = await makeTestDb()
    const { equipment, exercise } = await seedExerciseDetail(db)
    const { user } = await renderWithProviders(
      <EquipmentInvalidationHarness equipment={equipment} exercise={exercise} />,
      { db },
    )

    await user.click(screen.getByRole('button', { name: 'Open exercise' }))
    expect(await screen.findByRole('heading', { name: 'Bench Press' })).toBeInTheDocument()
    expect(screen.getByText('Plates')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit equipment' }))
    expect(await screen.findByRole('heading', { name: /edit equipment/i })).toBeInTheDocument()
    const name = screen.getByLabelText(/name/i)
    await user.clear(name)
    await user.type(name, 'Calibrated Plates')
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    expect(await screen.findByRole('heading', { name: 'Calibrated Plates' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open exercise' }))
    expect(await screen.findByRole('heading', { name: 'Bench Press' })).toBeInTheDocument()
    expect(screen.getByText('Calibrated Plates')).toBeInTheDocument()
    expect(screen.queryByText('Plates')).not.toBeInTheDocument()
  })

  it('evicts deleted exercise detail cache when revisiting the deleted route', async () => {
    const db = await makeTestDb()
    const { exercise } = await seedExerciseDetail(db)
    const { user } = await renderWithProviders(<ExerciseRevisitHarness exercise={exercise} />, {
      db,
      route: `/exercises/${idValue(exercise.id)}`,
    })
    expect(await screen.findByRole('heading', { name: 'Bench Press' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open exercise list' }))
    expect(await screen.findByRole('heading', { name: 'Exercises' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete cached exercise' }))
    expect(await screen.findByText('Exercise deleted')).toBeInTheDocument()
    expect(screen.getByText('Exercise detail cache: missing')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open deleted exercise' }))

    expect(screen.queryByRole('heading', { name: 'Bench Press' })).not.toBeInTheDocument()
    expect(await screen.findByText(/exercise not found/i)).toBeInTheDocument()
  })
})
