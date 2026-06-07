/**
 * EquipmentListPage — user-observable behaviors
 *
 * - when no equipment exists, renders an empty-state message and an Add link to /equipments/new
 * - when equipment exists, renders compact rows with name, unit, piece count, and combinable state
 * - when user taps a row, the app navigates to the equipment detail route
 */
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { makeTestDb } from '../../../../persistence/testing'
import { DefinitionsService } from '../../../../app'
import { App } from '../../../App'

async function seedEquipment(db: Awaited<ReturnType<typeof makeTestDb>>, name: string) {
  const service = new DefinitionsService(db)
  return service.createEquipment({
    name,
    isCombinable: true,
    unit: 'kg',
    pieces: [{ resistance: 12, quantity: 1, position: 0 }],
  })
}

describe('EquipmentListPage', () => {
  it('renders empty state and an Add link when no equipment exists', async () => {
    await renderWithProviders(<App />, { route: '/equipments' })

    expect(await screen.findByText(/no equipment yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /add/i })).toHaveAttribute('href', '/equipments/new')
  })

  it('renders compact rows with equipment summary', async () => {
    const db = await makeTestDb()
    await seedEquipment(db, 'Kettlebell')

    await renderWithProviders(<App />, { db, route: '/equipments' })

    expect(await screen.findByRole('button', { name: 'Kettlebell' })).toBeInTheDocument()
    expect(screen.getByText(/1 piece · kg/i)).toBeInTheDocument()
    expect(screen.getByText(/combinable/i)).toBeInTheDocument()
  })

  it('navigates from a compact row to the detail route', async () => {
    const db = await makeTestDb()
    await seedEquipment(db, 'Plates')

    const { user } = await renderWithProviders(<App />, { db, route: '/equipments' })
    await user.click(await screen.findByRole('button', { name: 'Plates' }))

    expect(await screen.findByRole('heading', { name: 'Plates' })).toBeInTheDocument()
    expect(screen.getByText(/pieces/i)).toBeInTheDocument()
  })
})
