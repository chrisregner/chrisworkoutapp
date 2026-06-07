// EquipmentDetailPage behavior inventory
//
// - detail route renders metadata and sorted pieces
// - detail route shows a not-found state for a missing equipment id
// - Edit action navigates to /equipments/:id/edit
// - Delete action opens the existing focused confirmation modal
// - Confirming delete navigates back to /equipments and removes the item from the visible list
// - regression: deleted equipment detail cache is evicted before revisiting the deleted route
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import { Button } from '@mantine/core'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { makeTestDb } from '../../../../persistence/testing'
import { DefinitionsService } from '../../../../app'
import { App } from '../../../App'
import { idValue } from '../../../boundaries/domainValues'
import type { EquipmentDef } from '../../../../domain'
import { useDeleteEquipment } from '../useDeleteEquipment'
import { equipmentKeys } from '../equipmentKeys'

function EquipmentRevisitHarness({ equipment }: { equipment: EquipmentDef }) {
  const navigate = useNavigate()
  const deleteEquipment = useDeleteEquipment()
  const queryClient = useQueryClient()
  const id = idValue(equipment.id)
  const cachedDetail = queryClient.getQueryData<EquipmentDef | null>(equipmentKeys.detail(id))

  return (
    <>
      <Button onClick={() => navigate('/equipments')}>Open equipment list</Button>
      <Button onClick={() => deleteEquipment.mutate(id)}>Delete cached equipment</Button>
      <Button onClick={() => navigate(`/equipments/${id}`)}>Open deleted equipment</Button>
      {deleteEquipment.isSuccess && <span>Equipment deleted</span>}
      <span>Equipment detail cache: {cachedDetail ? 'cached' : 'missing'}</span>
      <App />
    </>
  )
}

describe('EquipmentDetailPage', () => {
  it('renders metadata and sorted pieces', async () => {
    const db = await makeTestDb()
    const service = new DefinitionsService(db)
    const equipment = await service.createEquipment({
      name: 'Plates',
      description: 'Iron plates',
      isCombinable: true,
      unit: 'kg',
      pieces: [
        { resistance: 10, quantity: 2, position: 1 },
        { resistance: 5, quantity: 4, position: 0 },
      ],
    })

    await renderWithProviders(<App />, { db, route: `/equipments/${idValue(equipment.id)}` })

    expect(await screen.findByRole('heading', { name: 'Plates' })).toBeInTheDocument()
    expect(screen.getByText('Iron plates')).toBeInTheDocument()
    expect(screen.getByText(/combinable/i)).toBeInTheDocument()
    expect(screen.getByText('5 kg × 4')).toBeInTheDocument()
    expect(screen.getByText('10 kg × 2')).toBeInTheDocument()
  })

  it('shows a not-found state for a missing equipment id', async () => {
    const db = await makeTestDb()

    await renderWithProviders(<App />, {
      db,
      route: '/equipments/00000000-0000-4000-8000-000000000000',
    })

    expect(await screen.findByText(/equipment not found/i)).toBeInTheDocument()
  })

  it('navigates to edit route from the Edit action', async () => {
    const db = await makeTestDb()
    const service = new DefinitionsService(db)
    const equipment = await service.createEquipment({
      name: 'Dumbbell',
      isCombinable: false,
      unit: 'kg',
      pieces: [{ resistance: 20, quantity: 2, position: 0 }],
    })

    const { user } = await renderWithProviders(<App />, { db, route: `/equipments/${idValue(equipment.id)}` })
    await user.click(await screen.findByRole('button', { name: /equipment actions/i }))
    await user.click(await screen.findByRole('menuitem', { name: /edit/i }))

    expect(await screen.findByRole('heading', { name: /edit equipment/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/name/i)).toHaveValue('Dumbbell')
  })

  it('opens the delete confirmation modal from the Delete action', async () => {
    const db = await makeTestDb()
    const service = new DefinitionsService(db)
    const equipment = await service.createEquipment({
      name: 'Sandbag',
      isCombinable: false,
      unit: 'kg',
      pieces: [{ resistance: 50, quantity: 1, position: 0 }],
    })

    const { user } = await renderWithProviders(<App />, { db, route: `/equipments/${idValue(equipment.id)}` })
    await user.click(await screen.findByRole('button', { name: /equipment actions/i }))
    await user.click(await screen.findByRole('menuitem', { name: /delete/i }))

    const dialog = await screen.findByRole('dialog', { name: /delete equipment/i })
    expect(within(dialog).getByText('Sandbag')).toBeInTheDocument()
  })

  it('navigates back to list and removes the item from the visible list after confirming delete', async () => {
    const db = await makeTestDb()
    const service = new DefinitionsService(db)
    const deletedEquipment = await service.createEquipment({
      name: 'Delete me',
      isCombinable: false,
      unit: 'kg',
      pieces: [{ resistance: 50, quantity: 1, position: 0 }],
    })
    await service.createEquipment({
      name: 'Keep me',
      isCombinable: false,
      unit: 'kg',
      pieces: [{ resistance: 24, quantity: 1, position: 0 }],
    })

    const { user } = await renderWithProviders(<App />, {
      db,
      route: `/equipments/${idValue(deletedEquipment.id)}`,
    })

    await user.click(await screen.findByRole('button', { name: /equipment actions/i }))
    await user.click(await screen.findByRole('menuitem', { name: /delete/i }))

    const dialog = await screen.findByRole('dialog', { name: /delete equipment/i })
    await user.click(within(dialog).getByRole('button', { name: /^delete$/i }))

    expect(await screen.findByRole('heading', { name: 'Equipment' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Keep me' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete me' })).toBeNull()
  })

  it('evicts deleted equipment detail cache when revisiting the deleted route', async () => {
    const db = await makeTestDb()
    const service = new DefinitionsService(db)
    const equipment = await service.createEquipment({
      name: 'Cached delete',
      isCombinable: false,
      unit: 'kg',
      pieces: [{ resistance: 50, quantity: 1, position: 0 }],
    })

    const { user } = await renderWithProviders(<EquipmentRevisitHarness equipment={equipment} />, {
      db,
      route: `/equipments/${idValue(equipment.id)}`,
    })
    expect(await screen.findByRole('heading', { name: 'Cached delete' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open equipment list' }))
    expect(await screen.findByRole('heading', { name: 'Equipment' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete cached equipment' }))
    expect(await screen.findByText('Equipment deleted')).toBeInTheDocument()
    expect(screen.getByText('Equipment detail cache: missing')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open deleted equipment' }))

    expect(screen.queryByRole('heading', { name: 'Cached delete' })).not.toBeInTheDocument()
    expect(await screen.findByText(/equipment not found/i)).toBeInTheDocument()
  })
})
