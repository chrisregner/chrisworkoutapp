// ExerciseListPage behavior inventory
//
// - when no exercises exist, renders an empty-state message and Add link
// - when exercises exist, renders compact rows with name, quantifier, and equipment summary
// - tapping a row navigates to exercise detail
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { makeTestDb } from '../../../../persistence/testing'
import { DefinitionsService } from '../../../../app'
import { App } from '../../../App'
import { idValue } from '../../../boundaries/domainValues'

async function seedExerciseList(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const service = new DefinitionsService(db)
  const equipment = await service.createEquipment({
    name: 'Kettlebell',
    isCombinable: false,
    unit: 'kg',
    pieces: [{ resistance: 16, quantity: 1, position: 0 }],
  })
  const loaded = await service.createExercise({
    name: 'Goblet Squat',
    quantifierType: 'reps',
    equipmentId: idValue(equipment.id),
  })
  const bodyweight = await service.createExercise({
    name: 'Plank',
    quantifierType: 'seconds',
    equipmentId: null,
  })
  return { loaded, bodyweight }
}

describe('ExerciseListPage', () => {
  it('renders an empty-state message and Add link when no exercises exist', async () => {
    await renderWithProviders(<App />, { route: '/exercises' })

    expect(await screen.findByText(/no exercises yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^add$/i })).toHaveAttribute('href', '/exercises/new')
  })

  it('renders compact rows with name, quantifier, and equipment summary when exercises exist', async () => {
    const db = await makeTestDb()
    await seedExerciseList(db)

    await renderWithProviders(<App />, { db, route: '/exercises' })

    expect(await screen.findByRole('button', { name: 'Goblet Squat' })).toBeInTheDocument()
    expect(screen.getByText('reps · Kettlebell')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plank' })).toBeInTheDocument()
    expect(screen.getByText('seconds · bodyweight')).toBeInTheDocument()
  })

  it('navigates to exercise detail when a row is tapped', async () => {
    const db = await makeTestDb()
    const { loaded } = await seedExerciseList(db)

    const { user } = await renderWithProviders(<App />, { db, route: '/exercises' })
    await user.click(await screen.findByRole('button', { name: 'Goblet Squat' }))

    expect(await screen.findByRole('heading', { name: loaded.name })).toBeInTheDocument()
    expect(screen.getByText('Tracked by')).toBeInTheDocument()
  })
})
