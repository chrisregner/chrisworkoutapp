// EquipmentFormPage behavior inventory
//
// - /equipments/new creates equipment and returns to the list
// - /equipments/new adds/removes weight rows and persists the remaining pieces
// - /equipments/:id/edit opens prefilled values, saves changes, and returns to detail
// - /equipments/:id/edit shows a not-found state for a missing equipment id
// - invalid name/piece values show validation messages and block save
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { makeTestDb } from '../../../../persistence/testing'
import { DefinitionsService } from '../../../../app'
import { listEquipmentDefs } from '../../../../persistence/repositories'
import { App } from '../../../App'
import { idValue } from '../../../boundaries/domainValues'

async function seedEquipment(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const service = new DefinitionsService(db)
  return service.createEquipment({
    name: 'Kettlebell',
    isCombinable: false,
    unit: 'kg',
    pieces: [
      { resistance: 12, quantity: 1, position: 0 },
      { resistance: 16, quantity: 1, position: 1 },
    ],
  })
}

describe('EquipmentFormPage', () => {
  it('/equipments/new creates equipment and returns to the list', async () => {
    const db = await makeTestDb()
    const { user } = await renderWithProviders(<App />, { db, route: '/equipments/new' })

    expect(await screen.findByRole('heading', { name: /add equipment/i })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/name/i), 'Barbell')
    const weight = screen.getByLabelText(/weight \(kg\)/i)
    await user.clear(weight)
    await user.type(weight, '20')

    await user.click(screen.getByRole('button', { name: /create equipment/i }))

    expect(await screen.findByRole('heading', { name: 'Equipment' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Barbell' })).toBeInTheDocument()

    const [saved] = await listEquipmentDefs(db)
    expect(saved.name).toBe('Barbell')
    expect(saved.pieces).toHaveLength(1)
    expect(saved.pieces[0].resistance).toBe(20)
  })

  it('/equipments/new adds/removes weight rows and persists the remaining pieces', async () => {
    const db = await makeTestDb()
    const { user } = await renderWithProviders(<App />, { db, route: '/equipments/new' })

    await user.type(await screen.findByLabelText(/name/i), 'Adjustable dumbbell')

    const firstWeight = screen.getByLabelText(/weight 1 \(kg\)/i)
    await user.clear(firstWeight)
    await user.type(firstWeight, '10')

    const firstCount = screen.getByLabelText(/count 1/i)
    await user.clear(firstCount)
    await user.type(firstCount, '2')

    await user.click(screen.getByRole('button', { name: /add weight/i }))

    await user.type(screen.getByLabelText(/weight 2 \(kg\)/i), '15')
    const secondCount = screen.getByLabelText(/count 2/i)
    await user.clear(secondCount)
    await user.type(secondCount, '1')

    await user.click(screen.getByRole('button', { name: /remove weight 1/i }))
    await user.click(screen.getByRole('button', { name: /create equipment/i }))

    expect(await screen.findByRole('heading', { name: 'Equipment' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Adjustable dumbbell' })).toBeInTheDocument()

    const [saved] = await listEquipmentDefs(db)
    expect(saved.pieces).toHaveLength(1)
    expect(saved.pieces[0].resistance).toBe(15)
    expect(saved.pieces[0].quantity).toBe(1)
  })

  it('/equipments/:id/edit opens prefilled values, saves changes, and returns to detail', async () => {
    const db = await makeTestDb()
    const existing = await seedEquipment(db)
    const originalPieceIds = [...existing.pieces]
      .sort((a, b) => a.position - b.position)
      .map(p => p.id)

    const { user } = await renderWithProviders(<App />, {
      db,
      route: `/equipments/${idValue(existing.id)}/edit`,
    })

    expect(await screen.findByRole('heading', { name: /edit equipment/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/name/i)).toHaveValue('Kettlebell')
    expect(screen.getByLabelText(/weight \(kg\)/i)).toHaveValue('12')

    const nameInput = screen.getByLabelText(/name/i)
    await user.clear(nameInput)
    await user.type(nameInput, 'Kettlebell v2')

    const weight = screen.getByLabelText(/weight \(kg\)/i)
    await user.clear(weight)
    await user.type(weight, '14')

    const count = screen.getByLabelText(/^count$/i)
    await user.clear(count)
    await user.type(count, '2')

    await user.click(screen.getByRole('button', { name: /save changes/i }))

    expect(await screen.findByRole('heading', { name: 'Kettlebell v2' })).toBeInTheDocument()
    expect(screen.getByText('14 kg × 2')).toBeInTheDocument()

    const [updated] = await listEquipmentDefs(db)
    expect(updated.name).toBe('Kettlebell v2')
    expect(updated.pieces).toHaveLength(2)
    expect(
      [...updated.pieces]
        .sort((a, b) => a.position - b.position)
        .map(p => p.id),
    ).toEqual(originalPieceIds)
  })

  it('/equipments/:id/edit shows a not-found state for a missing equipment id', async () => {
    const db = await makeTestDb()

    await renderWithProviders(<App />, {
      db,
      route: '/equipments/00000000-0000-4000-8000-000000000000/edit',
    })

    expect(await screen.findByRole('heading', { name: /edit equipment/i })).toBeInTheDocument()
    expect(await screen.findByText(/equipment not found/i)).toBeInTheDocument()
  })

  it('invalid name/piece values show validation messages and block save', async () => {
    const db = await makeTestDb()
    const { user } = await renderWithProviders(<App />, { db, route: '/equipments/new' })

    await user.click(await screen.findByRole('button', { name: /create equipment/i }))

    expect(await screen.findByText(/name required/i)).toBeInTheDocument()
    expect(screen.getByText(/must be > 0/i)).toBeInTheDocument()
    expect(await listEquipmentDefs(db)).toHaveLength(0)
  })
})
