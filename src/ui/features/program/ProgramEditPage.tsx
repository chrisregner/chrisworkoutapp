import { Alert, Container, Loader } from '@mantine/core'
import { useParams } from 'react-router-dom'
import type { ProgramDef } from '../../../domain'
import { useProgramDetail } from './usePrograms'
import { ProgramStackEditor } from './ProgramStackEditor'

// Shared edit surface for both /programs/new and /programs/:id/edit.
function ProgramEditForm({ existing }: { existing?: ProgramDef }) {
  return <ProgramStackEditor existing={existing} />
}

// New program route: /programs/new
export function ProgramNewPage() {
  return <ProgramEditForm />
}

// Edit program route: /programs/:id/edit
export function ProgramEditPage() {
  const { id } = useParams<{ id: string }>()
  const { data: program, isLoading, error } = useProgramDetail(id ?? null)

  if (!id) {
    return (
      <Container size="sm" py="md">
        <Alert color="red">Program route is missing an id</Alert>
      </Container>
    )
  }

  if (isLoading) {
    return (
      <Container size="sm" py="md">
        <Loader mx="auto" />
      </Container>
    )
  }
  if (error || !program) {
    return (
      <Container size="sm" py="md">
        <Alert color="red">{error?.message ?? 'Program not found'}</Alert>
      </Container>
    )
  }

  return <ProgramEditForm existing={program} />
}
