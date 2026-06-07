import { Button, Container, Group, Stack, TextInput } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { ActionFooter } from '../../components/ActionFooter'
import { ListRow } from '../../components/ListRow'
import { OverflowActions } from '../../components/OverflowActions'
import { PageHeader } from '../../components/PageHeader'
import type { ProgramStackFormState } from './useProgramStackForm'

type Props = {
  state: ProgramStackFormState
  microcycleIndex: number
}

function dayTitle(label: string, index: number): string {
  return label || `Day ${index + 1}`
}

function daySummary(activityCount: number): string {
  if (activityCount === 1) return '1 activity'
  return `${activityCount} activities`
}

export function ProgramMicrocycleScreen({ state, microcycleIndex }: Props) {
  const microcycle = state.form.microcycles[microcycleIndex]
  if (!microcycle) return null
  const title = microcycle.label || `Microcycle ${microcycleIndex + 1}`

  return (
    <Container size="sm" py="md">
      <Stack>
        <PageHeader
          title={title}
          subtitle="Microcycle"
          back={{
            label: 'Back to program overview',
            onClick: () => state.setLocation({ screen: 'overview' }),
          }}
        />

        <TextInput
          label="Microcycle label"
          placeholder='e.g. "Heavy" or "Deload"'
          value={microcycle.label}
          onChange={e =>
            state.updateMicrocycle(microcycleIndex, {
              ...microcycle,
              label: e.currentTarget.value,
            })
          }
        />

        <Stack gap={0}>
          {microcycle.days.map((day, i) => {
            const rowTitle = dayTitle(day.label, i)
            return (
              <ListRow
                key={day.id}
                title={rowTitle}
                summary={daySummary(day.activities.length)}
                trailing={
                  <Group gap="xs" wrap="nowrap">
                    <Button
                      variant="subtle"
                      size="xs"
                      aria-label={rowTitle}
                      onClick={() =>
                        state.setLocation({
                          screen: 'day',
                          microcycleIndex,
                          dayIndex: i,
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
                          onClick: () => state.moveDay(microcycleIndex, i, 'up'),
                        },
                        {
                          label: 'Move down',
                          disabled: i === microcycle.days.length - 1,
                          onClick: () => state.moveDay(microcycleIndex, i, 'down'),
                        },
                        {
                          label: 'Invert day',
                          onClick: () => state.invertDay(microcycleIndex, i),
                        },
                        {
                          label: 'Remove day',
                          color: 'red',
                          onClick: () => state.removeDay(microcycleIndex, i),
                        },
                      ]}
                    />
                  </Group>
                }
              />
            )
          })}
        </Stack>

        <Button
          variant="outline"
          leftSection={<IconPlus size={16} />}
          onClick={() => state.addDay(microcycleIndex)}
        >
          Add day
        </Button>

        <ActionFooter>
          <Button onClick={() => state.setLocation({ screen: 'overview' })}>Done</Button>
        </ActionFooter>
      </Stack>
    </Container>
  )
}
