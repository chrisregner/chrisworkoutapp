import { Alert, Button, Container, Group, Stack, TextInput } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useNavigate } from 'react-router-dom'
import type { ProgramDef } from '../../../domain'
import { ActionFooter } from '../../components/ActionFooter'
import { ListRow } from '../../components/ListRow'
import { OverflowActions } from '../../components/OverflowActions'
import { PageHeader } from '../../components/PageHeader'
import type { ProgramStackFormState } from './useProgramStackForm'

type Props = {
  state: ProgramStackFormState
  existing?: ProgramDef
}

function microcycleTitle(label: string, index: number): string {
  return label || `Microcycle ${index + 1}`
}

function microcycleSummary(days: number): string {
  if (days === 1) return '1 day'
  return `${days} days`
}

export function ProgramOverviewScreen({ state, existing }: Props) {
  const navigate = useNavigate()

  return (
    <Container size="sm" py="md">
      <Stack>
        <PageHeader
          title={existing ? 'Edit program' : 'New program'}
          actions={
            <Button variant="subtle" onClick={() => navigate('/programs')}>
              Cancel
            </Button>
          }
        />

        <TextInput
          label="Program name"
          placeholder="e.g. 5-day upper/lower"
          value={state.form.name}
          onChange={e => state.setName(e.currentTarget.value)}
          required
        />

        <Stack gap={0}>
          {state.form.microcycles.map((mc, i) => {
            const title = microcycleTitle(mc.label, i)
            return (
              <ListRow
                key={mc.id}
                title={title}
                summary={microcycleSummary(mc.days.length)}
                trailing={
                  <Group gap="xs" wrap="nowrap">
                    <Button
                      variant="subtle"
                      size="xs"
                      aria-label={title}
                      onClick={() => state.setLocation({ screen: 'microcycle', microcycleIndex: i })}
                    >
                      Open
                    </Button>
                    <OverflowActions
                      label={`${title} actions`}
                      actions={[
                        {
                          label: 'Move up',
                          disabled: i === 0,
                          onClick: () => state.moveMicrocycle(i, 'up'),
                        },
                        {
                          label: 'Move down',
                          disabled: i === state.form.microcycles.length - 1,
                          onClick: () => state.moveMicrocycle(i, 'down'),
                        },
                        {
                          label: 'Invert microcycle',
                          onClick: () => state.invertMicrocycle(i),
                        },
                        {
                          label: 'Remove microcycle',
                          color: 'red',
                          onClick: () => state.removeMicrocycle(i),
                        },
                      ]}
                    />
                  </Group>
                }
              />
            )
          })}
        </Stack>

        <Button variant="outline" leftSection={<IconPlus size={16} />} onClick={state.addMicrocycle}>
          Add microcycle
        </Button>

        {state.saveError && <Alert color="red">{state.saveError}</Alert>}

        <ActionFooter>
          <Button loading={state.isPending} onClick={state.handleSave} disabled={!state.canSave}>
            {existing ? 'Save changes' : 'Create program'}
          </Button>
        </ActionFooter>
      </Stack>
    </Container>
  )
}
