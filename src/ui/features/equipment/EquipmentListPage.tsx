import {
  Alert,
  Button,
  Container,
  Loader,
  Stack,
  Text,
} from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { Link, useNavigate } from 'react-router-dom'
import { ListRow } from '../../components/ListRow'
import { PageHeader } from '../../components/PageHeader'
import { idValue } from '../../boundaries/domainValues'
import { useEquipmentList } from './useEquipmentList'

export function EquipmentListPage() {
  const navigate = useNavigate()
  const { data: items = [], isLoading, error } = useEquipmentList()

  return (
    <Container size="sm" py="md">
      <Stack>
        <PageHeader
          title="Equipment"
          actions={(
            <Button component={Link} to="/equipments/new" leftSection={<IconPlus size={16} />} size="sm">
              Add
            </Button>
          )}
        />

        {isLoading && <Loader mx="auto" />}
        {error && <Alert color="red">{error.message}</Alert>}

        {!isLoading && !error && items.length === 0 && (
          <Text c="dimmed" ta="center" mt="xl">
            No equipment yet. Add your first piece.
          </Text>
        )}

        {items.map(e => (
          <ListRow
            key={idValue(e.id)}
            title={e.name}
            summary={`${e.pieces.length} piece${e.pieces.length !== 1 ? 's' : ''} · ${e.unit}`}
            badges={e.isCombinable ? ['combinable'] : []}
            onClick={() => navigate(`/equipments/${idValue(e.id)}`)}
          />
        ))}
      </Stack>
    </Container>
  )
}
