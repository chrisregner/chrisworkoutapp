import { Alert, Container, Loader, Stack } from '@mantine/core'
import { useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { EquipmentForm } from './EquipmentForm'
import { useEquipmentDetail } from './useEquipmentDetail'

export function EquipmentEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: equipment, isLoading, error } = useEquipmentDetail(id ?? null)

  if (!id) {
    return (
      <Container size="sm" py="md">
        <Alert color="red">Equipment route is missing an id</Alert>
      </Container>
    )
  }

  if (isLoading) {
    return (
      <Container size="sm" py="md">
        <Loader mx="auto" />
      </Container>
    )
  }

  return (
    <Container size="sm" py="md">
      <Stack gap="md">
        <PageHeader
          title="Edit equipment"
          back={{ label: 'Back to equipment detail', onClick: () => navigate(`/equipments/${id}`) }}
        />

        {error && <Alert color="red">{error.message}</Alert>}
        {!error && !equipment && <Alert color="red">Equipment not found</Alert>}
        {equipment && (
          <EquipmentForm
            equipment={equipment}
            submitLabel="Save changes"
            onSaved={equipmentId => navigate(`/equipments/${equipmentId ?? id}`)}
          />
        )}
      </Stack>
    </Container>
  )
}
