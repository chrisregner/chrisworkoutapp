import {
  Alert,
  Button,
  Container,
  Loader,
  Stack,
  Text,
} from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ProgramDef } from '../../../domain'
import { hasHeavyLight } from '../../../domain'
import { idValue } from '../../boundaries/domainValues'
import { ListRow } from '../../components/ListRow'
import { OverflowActions } from '../../components/OverflowActions'
import { PageHeader } from '../../components/PageHeader'
import { useProgramList } from './usePrograms'
import { DeleteProgramModal } from './DeleteProgramModal'

function totalDays(p: ProgramDef): number {
  return p.microcycles.reduce((sum, mc) => sum + mc.days.length, 0)
}

function ProgramRow({
  program,
  onEdit,
  onDelete,
}: {
  program: ProgramDef
  onEdit: (p: ProgramDef) => void
  onDelete: (p: ProgramDef) => void
}) {
  const hl = hasHeavyLight(program)
  const days = totalDays(program)

  return (
    <ListRow
      title={program.name}
      summary={`${program.microcycles.length} microcycle${program.microcycles.length !== 1 ? 's' : ''} · ${days} day${days !== 1 ? 's' : ''}`}
      badges={hl ? ['Heavy/Light'] : []}
      trailing={(
        <OverflowActions
          label={`${program.name} actions`}
          actions={[
            { label: 'Edit', onClick: () => onEdit(program) },
            { label: 'Delete', color: 'red', onClick: () => onDelete(program) },
          ]}
        />
      )}
    />
  )
}

export function ProgramListPage() {
  const navigate = useNavigate()
  const { data: programs = [], isLoading, error } = useProgramList()
  const [deleteProgram, setDeleteProgram] = useState<ProgramDef | null>(null)

  return (
    <Container size="sm" py="md">
      <Stack>
        <PageHeader
          title="Programs"
          actions={(
            <Button component={Link} to="/programs/new" leftSection={<IconPlus size={16} />} size="sm">
              Add
            </Button>
          )}
        />

        {isLoading && <Loader mx="auto" />}
        {error && <Alert color="red">{error.message}</Alert>}

        {!isLoading && !error && programs.length === 0 && (
          <Text c="dimmed" ta="center" mt="xl">
            No programs yet. Add your first program.
          </Text>
        )}

        {programs.map(p => (
          <ProgramRow
            key={idValue(p.id)}
            program={p}
            onEdit={prog => navigate(`/programs/${idValue(prog.id)}/edit`)}
            onDelete={setDeleteProgram}
          />
        ))}
      </Stack>

      <DeleteProgramModal program={deleteProgram} onClose={() => setDeleteProgram(null)} />
    </Container>
  )
}
