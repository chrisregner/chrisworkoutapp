import {
  Alert,
  Group,
  NumberInput,
  Radio,
  Select,
  Stack,
  Text,
} from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useDefinitions } from '../../../providers/AppServicesProvider'
import { exerciseQueries } from '../../exercise/exerciseKeys'
import { progressionQueries } from '../../progression/progressionKeys'
import type { ExerciseActivityForm } from '../programFormTypes'
import { FreestyleRestEditor } from './FreestyleRestEditor'

type Props = {
  activity: ExerciseActivityForm
  activityLabel: string
  controls: ReactNode
  onChange: (updated: ExerciseActivityForm) => void
}

export function ExerciseActivityEditor({ activity, activityLabel, controls, onChange }: Props) {
  const definitions = useDefinitions()
  const { data: exercises = [] } = useQuery(exerciseQueries.list(definitions))
  const { data: progressions = [] } = useQuery({
    ...progressionQueries.byExercise(definitions, activity.exerciseId),
    enabled: !!activity.exerciseId,
  })

  const exerciseOptions = exercises.map(e => ({ value: e.id as string, label: e.name }))
  const progressionOptions = [
    { value: '', label: 'None (freestyle)' },
    ...progressions.map(p => ({ value: p.id as string, label: p.name })),
  ]
  const selectedProgression = activity.progressionId
    ? progressions.find(p => (p.id as string) === activity.progressionId)
    : undefined
  const isHL = selectedProgression?.body.kind === 'heavyLight'

  function handleExerciseChange(newExerciseId: string | null) {
    onChange({
      ...activity,
      exerciseId: newExerciseId ?? '',
      progressionId: '',
      hlPick: '',
    })
  }

  function handleProgressionChange(newProgressionId: string | null) {
    const progressionId = newProgressionId ?? ''
    const progression = progressions.find(p => (p.id as string) === progressionId)
    onChange({
      ...activity,
      progressionId,
      hlPick: progression?.body.kind === 'heavyLight' ? activity.hlPick : '',
    })
  }

  return (
    <Stack gap="xs" p="xs" style={{ border: '1px solid var(--mantine-color-default-border)', borderRadius: 8 }}>
      <Group justify="space-between" align="center">
        <Text size="xs" fw={500} c="dimmed">EXERCISE</Text>
        {controls}
      </Group>

      <Group grow>
        <Select
          label="Exercise"
          size="xs"
          placeholder="Pick exercise"
          data={exerciseOptions}
          value={activity.exerciseId || null}
          onChange={handleExerciseChange}
          searchable
        />
        <Select
          label="Role"
          size="xs"
          data={[
            { value: 'warmup', label: 'Warmup' },
            { value: 'main', label: 'Main' },
            { value: 'cooldown', label: 'Cooldown' },
          ]}
          value={activity.role}
          onChange={role => onChange({ ...activity, role: (role ?? 'main') as typeof activity.role })}
        />
      </Group>

      {activity.exerciseId && (
        <Select
          label="Progression"
          size="xs"
          data={progressionOptions}
          value={activity.progressionId || null}
          onChange={handleProgressionChange}
          placeholder="None (freestyle)"
          clearable
        />
      )}

      {isHL && (
        <Radio.Group
          label="Heavy/Light pick"
          value={activity.hlPick}
          onChange={hlPick => onChange({ ...activity, hlPick: hlPick as '' | 'heavy' | 'light' })}
        >
          <Group mt={4}>
            <Radio value="heavy" label="Heavy" size="xs" />
            <Radio value="light" label="Light" size="xs" />
          </Group>
        </Radio.Group>
      )}

      {!activity.exerciseId && (
        <Alert color="red" variant="light" py={4} px="xs">
          <Text size="xs">Exercise required.</Text>
        </Alert>
      )}

      {isHL && !activity.hlPick && (
        <Alert color="red" variant="light" py={4} px="xs">
          <Text size="xs">Heavy/Light pick required for this progression.</Text>
        </Alert>
      )}

      {activity.exerciseId && !activity.progressionId && (
        <Stack gap="xs">
          <Text size="xs" c="dimmed" fw={500}>Freestyle sets</Text>
          <Group grow>
            <NumberInput
              label="Sets"
              size="xs"
              min={1}
              value={Number(activity.fallbackSets) || ''}
              onChange={fallbackSets => onChange({ ...activity, fallbackSets: String(fallbackSets ?? '') })}
              error={!activity.fallbackSets ? 'Required' : undefined}
            />
            <NumberInput
              label="Reps / seconds"
              size="xs"
              min={1}
              value={Number(activity.fallbackQuantifierValue) || ''}
              onChange={fallbackQuantifierValue =>
                onChange({ ...activity, fallbackQuantifierValue: String(fallbackQuantifierValue ?? '') })
              }
              error={!activity.fallbackQuantifierValue ? 'Required' : undefined}
            />
          </Group>
          <FreestyleRestEditor
            activityLabel={activityLabel}
            value={activity.fallbackRestBetweenSets}
            onChange={fallbackRestBetweenSets => onChange({ ...activity, fallbackRestBetweenSets })}
          />
        </Stack>
      )}
    </Stack>
  )
}
