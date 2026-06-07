import { Anchor, Button, Container, Loader, Stack, Text } from '@mantine/core'
import { IconListDetails } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import type { ProgramDef } from '../../../domain'
import { idValue } from '../../boundaries/domainValues'
import { ListRow } from '../../components/ListRow'
import { PageHeader } from '../../components/PageHeader'
import { useProgramList } from '../program/usePrograms'

function totalDays(program: ProgramDef): number {
  return program.microcycles.reduce((sum, microcycle) => sum + microcycle.days.length, 0)
}

function pluralize(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? '' : 's'}`
}

function programSummary(program: ProgramDef): string {
  return `${pluralize(program.microcycles.length, 'microcycle')} · ${pluralize(totalDays(program), 'day')}`
}

export function HomePage() {
  const { data: programs = [], isLoading, error } = useProgramList()

  return (
    <Container size="sm" py="md">
      <Stack gap="lg">
        <PageHeader title="Next workout" subtitle="Rolling rotation, not a weekly calendar." />

        {isLoading && <Loader mx="auto" />}

        {error && (
          <Text c="red" role="alert">
            {error.message}
          </Text>
        )}

        {!isLoading && !error && programs.length === 0 && (
          <Stack gap="md">
            <Text c="dimmed">
              No program exists yet. Build the rotation first, then the home screen can point at
              the next workout.
            </Text>
            <Button component={Link} to="/programs" leftSection={<IconListDetails size={16} />}>
              Programs
            </Button>
          </Stack>
        )}

        {!isLoading && !error && programs.length > 0 && (
          <Stack gap="sm">
            <Text size="sm" fw={700} c="dimmed">
              Available programs
            </Text>
            <Stack gap={0}>
              {programs.map(program => (
                <ListRow
                  key={idValue(program.id)}
                  title={program.name}
                  summary={programSummary(program)}
                />
              ))}
            </Stack>
            <Anchor component={Link} to="/programs">
              Programs
            </Anchor>
          </Stack>
        )}
      </Stack>
    </Container>
  )
}
