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
import { useExerciseList } from './useExerciseList'

export function ExerciseListPage() {
  const navigate = useNavigate()
  const { data: items = [], isLoading, error } = useExerciseList()

  return (
    <Container size="sm" py="md">
      <Stack>
        <PageHeader
          title="Exercises"
          actions={(
            <Button component={Link} to="/exercises/new" leftSection={<IconPlus size={16} />} size="sm">
              Add
            </Button>
          )}
        />

        {isLoading && <Loader mx="auto" />}
        {error && <Alert color="red">{error.message}</Alert>}

        {!isLoading && !error && items.length === 0 && (
          <Text c="dimmed" ta="center" mt="xl">
            No exercises yet. Add your first exercise.
          </Text>
        )}

        {items.map(exercise => (
          <ListRow
            key={idValue(exercise.id)}
            title={exercise.name}
            summary={
              exercise.equipment
                ? `${exercise.quantifierType} · ${exercise.equipment.name}`
                : `${exercise.quantifierType} · bodyweight`
            }
            badges={exercise.shouldCombineResistance ? ['combines resistance'] : []}
            onClick={() => navigate(`/exercises/${idValue(exercise.id)}`)}
          />
        ))}
      </Stack>
    </Container>
  )
}
