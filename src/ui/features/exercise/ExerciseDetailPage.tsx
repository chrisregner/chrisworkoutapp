import { Alert, Container, Loader, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { OverflowActions } from '../../components/OverflowActions'
import { PageHeader } from '../../components/PageHeader'
import { SectionList } from '../../components/SectionList'
import { idValue } from '../../boundaries/domainValues'
import { DeleteExerciseModal } from './DeleteExerciseModal'
import { ProgressionsSection } from './ProgressionsSection'
import { useExerciseDetail } from './useExerciseDetail'
import type { ExerciseDef } from '../../../domain'

export function ExerciseDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: exercise, isLoading, error } = useExerciseDetail(id ?? null)
  const [deleteExercise, setDeleteExercise] = useState<ExerciseDef | null>(null)

  if (!id) {
    return (
      <Container size="sm" py="md">
        <Alert color="red">Exercise route is missing an id</Alert>
      </Container>
    )
  }

  return (
    <Container size="sm" py="md">
      <Stack gap="md">
        {isLoading && <Loader mx="auto" />}
        {error && <Alert color="red">{error.message}</Alert>}
        {!isLoading && !error && !exercise && <Alert color="red">Exercise not found</Alert>}

        {exercise && (
          <>
            <PageHeader
              title={exercise.name}
              back={{ label: 'Back to exercises', onClick: () => navigate('/exercises') }}
              actions={(
                <OverflowActions
                  label="Exercise actions"
                  actions={[
                    { label: 'Edit', onClick: () => navigate(`/exercises/${idValue(exercise.id)}/edit`) },
                    { label: 'Delete', color: 'red', onClick: () => setDeleteExercise(exercise) },
                  ]}
                />
              )}
            />

            {exercise.description && <Text>{exercise.description}</Text>}

            <SectionList
              items={[
                { label: 'Tracked by', value: exercise.quantifierType },
                { label: 'Equipment', value: exercise.equipment ? exercise.equipment.name : 'Bodyweight' },
                { label: 'Combine resistance', value: exercise.shouldCombineResistance ? 'Yes' : 'No' },
              ]}
            />

            <ProgressionsSection exercise={exercise} />
          </>
        )}
      </Stack>

      <DeleteExerciseModal
        exercise={deleteExercise}
        onClose={() => setDeleteExercise(null)}
        onDeleted={() => navigate('/exercises')}
      />
    </Container>
  )
}
