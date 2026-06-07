import { Button, Container, Stack } from '@mantine/core'
import { ActionFooter } from '../../components/ActionFooter'
import { OverflowActions } from '../../components/OverflowActions'
import { PageHeader } from '../../components/PageHeader'
import { ExerciseActivityEditor } from './components/ExerciseActivityEditor'
import { RestActivityEditor } from './components/RestActivityEditor'
import type { ProgramStackFormState } from './useProgramStackForm'

type Props = {
  state: ProgramStackFormState
  microcycleIndex: number
  dayIndex: number
  activityIndex: number
}

export function ProgramActivityScreen({ state, microcycleIndex, dayIndex, activityIndex }: Props) {
  const microcycle = state.form.microcycles[microcycleIndex]
  const day = microcycle?.days[dayIndex]
  const activity = day?.activities[activityIndex]
  if (!microcycle || !day || !activity) return null

  const activityLabel = `Microcycle ${microcycleIndex + 1} Day ${dayIndex + 1} Activity ${activityIndex + 1}`
  const title = activity.kind === 'rest' ? `Rest ${activityIndex + 1}` : `Exercise ${activityIndex + 1}`
  const controls = (
    <OverflowActions
      label={`${title} actions`}
      actions={[
        {
          label: 'Move up',
          disabled: activityIndex === 0,
          onClick: () => state.moveActivity(microcycleIndex, dayIndex, activityIndex, 'up'),
        },
        {
          label: 'Move down',
          disabled: activityIndex === day.activities.length - 1,
          onClick: () => state.moveActivity(microcycleIndex, dayIndex, activityIndex, 'down'),
        },
        {
          label: 'Remove activity',
          color: 'red',
          onClick: () => state.removeActivity(microcycleIndex, dayIndex, activityIndex),
        },
      ]}
    />
  )

  return (
    <Container size="sm" py="md">
      <Stack>
        <PageHeader
          title={title}
          subtitle={day.label || `Day ${dayIndex + 1}`}
          back={{
            label: 'Back to day',
            onClick: () => state.setLocation({ screen: 'day', microcycleIndex, dayIndex }),
          }}
        />

        {activity.kind === 'rest' ? (
          <RestActivityEditor
            activity={activity}
            activityLabel={activityLabel}
            controls={controls}
            onChange={updated =>
              state.updateActivity(microcycleIndex, dayIndex, activityIndex, updated)
            }
          />
        ) : (
          <ExerciseActivityEditor
            activity={activity}
            activityLabel={activityLabel}
            controls={controls}
            onChange={updated =>
              state.updateActivity(microcycleIndex, dayIndex, activityIndex, updated)
            }
          />
        )}

        <ActionFooter>
          <Button onClick={() => state.setLocation({ screen: 'day', microcycleIndex, dayIndex })}>
            Done
          </Button>
        </ActionFooter>
      </Stack>
    </Container>
  )
}
