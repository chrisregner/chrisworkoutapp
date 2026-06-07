import { Button, Group, Loader, Menu, Stack, Text } from '@mantine/core'
import { IconChevronDown, IconList, IconPlus } from '@tabler/icons-react'
import { useNavigate } from 'react-router-dom'
import { ListRow } from '../../components/ListRow'
import { useProgressionsByExercise } from '../progression/useProgressionsByExercise'
import type { ExerciseDef, ProgressionDef } from '../../../domain'
import { idValue } from '../../boundaries/domainValues'

function stepCount(p: ProgressionDef): number {
  return p.body.volumeSets.length
}

export function ProgressionsSection({ exercise }: { exercise: ExerciseDef }) {
  const navigate = useNavigate()
  const exerciseId = idValue(exercise.id)
  const { data: progressions = [], isLoading } = useProgressionsByExercise(exerciseId)

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="center">
        <Text size="xs" c="dimmed" fw={500}>Progressions</Text>
        <Menu position="bottom-end" withinPortal={false}>
          <Menu.Target>
            <Button
              variant="subtle"
              size="xs"
              leftSection={<IconPlus size={12} />}
              rightSection={<IconChevronDown size={12} />}
            >
              Add
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={() => navigate(`/exercises/${exerciseId}/progressions/new?kind=linear`)}>
              Linear
            </Menu.Item>
            <Menu.Item onClick={() => navigate(`/exercises/${exerciseId}/progressions/new?kind=heavyLight`)}>
              Heavy/Light
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </Group>

      {isLoading && <Loader size="xs" />}

      {!isLoading && progressions.length === 0 && (
        <Text size="xs" c="dimmed">None yet.</Text>
      )}

      {progressions.map(p => (
        <ListRow
          key={idValue(p.id)}
          title={p.name}
          summary={`${stepCount(p)} step${stepCount(p) !== 1 ? 's' : ''}`}
          badges={[p.body.kind]}
          trailing={<IconList size={16} aria-hidden />}
          onClick={() => navigate(`/progressions/${idValue(p.id)}`)}
        />
      ))}
    </Stack>
  )
}
