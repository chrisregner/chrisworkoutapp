import { Alert, Container, Loader, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { OverflowActions } from '../../components/OverflowActions'
import { PageHeader } from '../../components/PageHeader'
import { SectionList } from '../../components/SectionList'
import { idValue, numericValue } from '../../boundaries/domainValues'
import { DeleteEquipmentModal } from './DeleteEquipmentModal'
import { useEquipmentDetail } from './useEquipmentDetail'
import type { EquipmentDef } from '../../../domain'

function pieceLabel(piece: EquipmentDef['pieces'][number], unit: EquipmentDef['unit']) {
  return `${numericValue(piece.resistance)} ${unit} × ${numericValue(piece.quantity)}`
}

export function EquipmentDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: equipment, isLoading, error } = useEquipmentDetail(id ?? null)
  const [deleteEquipment, setDeleteEquipment] = useState<EquipmentDef | null>(null)

  if (!id) {
    return (
      <Container size="sm" py="md">
        <Alert color="red">Equipment route is missing an id</Alert>
      </Container>
    )
  }

  const sortedPieces = equipment
    ? [...equipment.pieces].sort((a, b) => numericValue(a.resistance) - numericValue(b.resistance))
    : []

  return (
    <Container size="sm" py="md">
      <Stack gap="md">
        {isLoading && <Loader mx="auto" />}
        {error && <Alert color="red">{error.message}</Alert>}
        {!isLoading && !error && !equipment && <Alert color="red">Equipment not found</Alert>}

        {equipment && (
          <>
            <PageHeader
              title={equipment.name}
              back={{ label: 'Back to equipment', onClick: () => navigate('/equipments') }}
              actions={(
                <OverflowActions
                  label="Equipment actions"
                  actions={[
                    { label: 'Edit', onClick: () => navigate(`/equipments/${idValue(equipment.id)}/edit`) },
                    { label: 'Delete', color: 'red', onClick: () => setDeleteEquipment(equipment) },
                  ]}
                />
              )}
            />

            {equipment.description && <Text>{equipment.description}</Text>}

            <SectionList
              items={[
                { label: 'Combination', value: equipment.isCombinable ? 'Combinable' : 'Not combinable' },
                { label: 'Unit', value: equipment.unit },
              ]}
            />

            <SectionList
              title="Pieces"
              items={sortedPieces.map((piece, index) => ({
                label: `Piece ${index + 1}`,
                value: pieceLabel(piece, equipment.unit),
              }))}
            />
          </>
        )}
      </Stack>

      <DeleteEquipmentModal
        equipment={deleteEquipment}
        onClose={() => setDeleteEquipment(null)}
        onDeleted={() => navigate('/equipments')}
      />
    </Container>
  )
}
