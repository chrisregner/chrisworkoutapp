// ExerciseFormPage behavior inventory
//
// - /exercises/new creates an exercise and returns to the list
// - /exercises/:id/edit opens prefilled values, saves changes, and returns to detail
// - equipment selection and combine-resistance behavior persist
// - invalid required fields show validation and block save
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { makeTestDb } from '../../../../persistence/testing'
import { DefinitionsService } from '../../../../app'
import { App } from '../../../App'
import { idValue } from '../../../boundaries/domainValues'

async function seedExercise(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const service = new DefinitionsService(db)
  const equipment = await service.createEquipment({
    name: 'Plates',
    isCombinable: true,
    unit: 'kg',
    pieces: [{ resistance: 2.5, quantity: 4, position: 0 }],
  })
  const exercise = await service.createExercise({
    name: 'Old Name',
    description: 'old note',
    quantifierType: 'reps',
    equipmentId: idValue(equipment.id),
    shouldCombineResistance: true,
  })
  return { service, equipment, exercise }
}

describe('ExerciseFormPage', () => {
  it('/exercises/new creates an exercise and returns to the list', async () => {
    const db = await makeTestDb()
    const service = new DefinitionsService(db)
    const { user } = await renderWithProviders(<App />, { db, route: '/exercises/new' })

    expect(await screen.findByRole('heading', { name: /add exercise/i })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/name/i), 'New Exercise')
    await user.click(screen.getByRole('button', { name: /create exercise/i }))

    expect(await screen.findByRole('heading', { name: 'Exercises' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'New Exercise' })).toBeInTheDocument()

    const list = await service.listExercises()
    expect(list.map(e => e.name)).toContain('New Exercise')
  })

  it('/exercises/:id/edit opens prefilled values, saves changes, and returns to detail', async () => {
    const db = await makeTestDb()
    const { service, exercise } = await seedExercise(db)
    const { user } = await renderWithProviders(<App />, {
      db,
      route: `/exercises/${idValue(exercise.id)}/edit`,
    })

    expect(await screen.findByRole('heading', { name: /edit exercise/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/name/i)).toHaveValue('Old Name')
    expect(screen.getByLabelText(/notes/i)).toHaveValue('old note')

    const name = screen.getByLabelText(/name/i)
    await user.clear(name)
    await user.type(name, 'Renamed Exercise')
    await user.click(screen.getByRole('radio', { name: /seconds/i }))
    await user.click(screen.getByRole('button', { name: /save changes/i }))

    expect(await screen.findByRole('heading', { name: 'Renamed Exercise' })).toBeInTheDocument()
    expect(screen.getByText('seconds')).toBeInTheDocument()

    const updated = (await service.listExercises()).find(e => idValue(e.id) === idValue(exercise.id))
    expect(updated?.name).toBe('Renamed Exercise')
    expect(updated?.quantifierType).toBe('seconds')
  })

  it('persists equipment selection and combine-resistance behavior', async () => {
    const db = await makeTestDb()
    const service = new DefinitionsService(db)
    await service.createEquipment({
      name: 'Plates',
      isCombinable: true,
      unit: 'kg',
      pieces: [{ resistance: 2.5, quantity: 4, position: 0 }],
    })
    const { user } = await renderWithProviders(<App />, { db, route: '/exercises/new' })

    await user.type(await screen.findByLabelText(/name/i), 'Bench Press')
    await user.click(screen.getByPlaceholderText(/none/i))
    await user.click(await screen.findByRole('option', { name: /plates/i }))
    await user.click(await screen.findByLabelText(/add weights together/i))
    await user.click(screen.getByRole('button', { name: /create exercise/i }))

    expect(await screen.findByRole('heading', { name: 'Exercises' })).toBeInTheDocument()
    expect(await screen.findByText('reps · Plates')).toBeInTheDocument()
    expect(screen.getByText(/combines resistance/i)).toBeInTheDocument()

    const created = (await service.listExercises()).find(e => e.name === 'Bench Press')
    expect(created?.equipment?.name).toBe('Plates')
    expect(created?.shouldCombineResistance).toBe(true)
  })

  it('shows validation for required fields and blocks save', async () => {
    const db = await makeTestDb()
    const service = new DefinitionsService(db)
    const { user } = await renderWithProviders(<App />, { db, route: '/exercises/new' })

    await user.click(await screen.findByRole('button', { name: /create exercise/i }))

    expect(await screen.findByText(/name required/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /add exercise/i })).toBeInTheDocument()
    expect(await service.listExercises()).toHaveLength(0)
  })
})
