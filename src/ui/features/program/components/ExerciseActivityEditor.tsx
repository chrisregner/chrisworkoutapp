import {
  Alert,
  Group,
  NumberInput,
  Radio,
  Select,
  Stack,
  Text,
} from '@mantine/core'
import type { ReactNode } from 'react'
import { useExerciseList } from '../../exercise/useExerciseList'
import { useProgressionsByExercise } from '../../progression/useProgressionsByExercise'
import { heavyLightPickFromValue, idValue, slotRoleFromSelect } from '../../../boundaries/domainValues'
import type { ExerciseActivityForm } from '../programFormTypes'
import { positiveWholeNumberFormError } from '../programFormValidation'
import { FreestyleRestEditor } from './FreestyleRestEditor'

type Props = {
  activity: ExerciseActivityForm
  activityLabel: string
  controls: ReactNode
  onChange: (updated: ExerciseActivityForm) => void
}

export function ExerciseActivityEditor({ activity, activityLabel, controls, onChange }: Props) {
  const { data: exercises = [] } = useExerciseList()
  const { data: progressions = [] } = useProgressionsByExercise(activity.exerciseId || null)

  const exerciseOptions = exercises.map(e => ({ value: idValue(e.id), label: e.name }))
  const progressionOptions = [
    { value: '', label: 'None (freestyle)' },
    ...progressions.map(p => ({ value: idValue(p.id), label: p.name })),
  ]
  const selectedProgression = activity.progressionId
    ? progressions.find(p => idValue(p.id) === activity.progressionId)
    : undefined
  const isHL = activity.progressionKind === 'heavyLight' || selectedProgression?.body.kind === 'heavyLight'

  function handleExerciseChange(newExerciseId: string | null) {
    onChange({
      ...activity,
      exerciseId: newExerciseId ?? '',
      progressionId: '',
      progressionKind: '',
      hlPick: '',
    })
  }

  function handleProgressionChange(newProgressionId: string | null) {
    const progressionId = newProgressionId ?? ''
    const progression = progressions.find(p => idValue(p.id) === progressionId)
    onChange({
      ...activity,
      progressionId,
      progressionKind: progression?.body.kind ?? '',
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
          onChange={role => onChange({ ...activity, role: slotRoleFromSelect(role, activity.role) })}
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
          onChange={hlPick => onChange({ ...activity, hlPick: heavyLightPickFromValue(hlPick) })}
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
              error={positiveWholeNumberFormError(activity.fallbackSets)}
            />
            <NumberInput
              label="Reps / seconds"
              size="xs"
              min={1}
              value={Number(activity.fallbackQuantifierValue) || ''}
              onChange={fallbackQuantifierValue =>
                onChange({ ...activity, fallbackQuantifierValue: String(fallbackQuantifierValue ?? '') })
              }
              error={positiveWholeNumberFormError(activity.fallbackQuantifierValue)}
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
