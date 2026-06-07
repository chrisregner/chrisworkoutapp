import { Alert, Button, Container, Group, Stack, Text, TextInput } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { ActionFooter } from '../../components/ActionFooter'
import { ListRow } from '../../components/ListRow'
import { OverflowActions } from '../../components/OverflowActions'
import { PageHeader } from '../../components/PageHeader'
import type { ActivityForm } from './programFormTypes'
import type { ProgramStackFormState } from './useProgramStackForm'

type Props = {
  state: ProgramStackFormState
  microcycleIndex: number
  dayIndex: number
}

function activityTitle(activity: ActivityForm, index: number): string {
  const prefix = `Activity ${index + 1}`
  if (activity.kind === 'rest') return `${prefix}: Rest`
  return `${prefix}: Exercise`
}

function activitySummary(activity: ActivityForm): string {
  if (activity.kind === 'rest') {
    return `${activity.range.defaultSeconds || '?'} sec rest`
  }
  const source = activity.progressionId ? 'progression' : 'freestyle'
  return `${activity.role}, ${source}`
}

export function ProgramDayScreen({ state, microcycleIndex, dayIndex }: Props) {
  const microcycle = state.form.microcycles[microcycleIndex]
  const day = microcycle?.days[dayIndex]
  if (!microcycle || !day) return null
  const title = day.label || `Day ${dayIndex + 1}`
  const hasNoExercise = !day.activities.some(activity => activity.kind === 'exercise')

  return (
    <Container size="sm" py="md">
      <Stack>
        <PageHeader
          title={title}
          subtitle={microcycle.label || `Microcycle ${microcycleIndex + 1}`}
          back={{
            label: 'Back to microcycle',
            onClick: () => state.setLocation({ screen: 'microcycle', microcycleIndex }),
          }}
        />

        <TextInput
          label="Day label"
          placeholder={`e.g. Heavy Day ${dayIndex + 1}`}
          value={day.label}
          onChange={e =>
            state.updateDay(microcycleIndex, dayIndex, {
              ...day,
              label: e.currentTarget.value,
            })
          }
        />

        {hasNoExercise && (
          <Alert color="yellow" variant="light">
            <Text size="sm">Day must contain at least one exercise slot.</Text>
          </Alert>
        )}

        <Stack gap={0}>
          {day.activities.map((activity, i) => {
            const rowTitle = activityTitle(activity, i)
            return (
              <ListRow
                key={activity._key}
                title={rowTitle}
                summary={activitySummary(activity)}
                trailing={
                  <Group gap="xs" wrap="nowrap">
                    <Button
                      variant="subtle"
                      size="xs"
                      aria-label={rowTitle}
                      onClick={() =>
                        state.setLocation({
                          screen: 'activity',
                          microcycleIndex,
                          dayIndex,
                          activityIndex: i,
                        })
                      }
                    >
                      Open
                    </Button>
                    <OverflowActions
                      label={`${rowTitle} actions`}
                      actions={[
                        {
                          label: 'Move up',
                          disabled: i === 0,
                          onClick: () => state.moveActivity(microcycleIndex, dayIndex, i, 'up'),
                        },
                        {
                          label: 'Move down',
                          disabled: i === day.activities.length - 1,
                          onClick: () => state.moveActivity(microcycleIndex, dayIndex, i, 'down'),
                        },
                        {
                          label: 'Remove activity',
                          color: 'red',
                          onClick: () => state.removeActivity(microcycleIndex, dayIndex, i),
                        },
                      ]}
                    />
                  </Group>
                }
              />
            )
          })}
        </Stack>

        <Group gap="xs">
          <Button
            variant="outline"
            leftSection={<IconPlus size={16} />}
            onClick={() => state.addExerciseActivity(microcycleIndex, dayIndex)}
          >
            Add exercise
          </Button>
          <Button
            variant="outline"
            leftSection={<IconPlus size={16} />}
            onClick={() => state.addRestActivity(microcycleIndex, dayIndex)}
          >
            Add rest
          </Button>
        </Group>

        <ActionFooter>
          <Button onClick={() => state.setLocation({ screen: 'microcycle', microcycleIndex })}>
            Done
          </Button>
        </ActionFooter>
      </Stack>
    </Container>
  )
}
