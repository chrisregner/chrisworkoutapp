import { Container, Stack } from '@mantine/core'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { EquipmentForm } from './EquipmentForm'

export function EquipmentNewPage() {
  const navigate = useNavigate()

  return (
    <Container size="sm" py="md">
      <Stack gap="md">
        <PageHeader
          title="Add equipment"
          back={{ label: 'Back to equipment', onClick: () => navigate('/equipments') }}
        />
        <EquipmentForm submitLabel="Create equipment" onSaved={() => navigate('/equipments')} />
      </Stack>
    </Container>
  )
}
