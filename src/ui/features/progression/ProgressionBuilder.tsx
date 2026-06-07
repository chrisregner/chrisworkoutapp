import { Alert, Button, Fieldset, Group, Stack } from '@mantine/core'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ExerciseDef, ProgressionDef } from '../../../domain'
import { idValue } from '../../boundaries/domainValues'
import { SortPriorityControl } from './SortPriorityControl'
import { DeleteProgressionModal } from './DeleteProgressionModal'
import { ProgressionAxesSection } from './ProgressionAxesSection'
import { ProgressionBasicsSection } from './ProgressionBasicsSection'
import { ProgressionBuilderHeader } from './ProgressionBuilderHeader'
import { ProgressionGridSection } from './ProgressionGridSection'
import { ProgressionRestFieldset } from './ProgressionRestFieldset'
import { ResistanceFieldset } from './ResistanceFieldset'
import type { ProgressionKind } from './saveProgressionState'
import { useProgressionSortOrder } from './useProgressionSortOrder'
import { useSaveProgression } from './useSaveProgression'
import { useSaveProgressionForm } from './useSaveProgressionForm'

type Props = {
  routeMode: 'create' | 'view' | 'edit'
  resetKey: string
  exercise: ExerciseDef
  progression?: ProgressionDef
  kind: ProgressionKind
}

function kindLabel(kind: ProgressionKind): string {
  return kind === 'heavyLight' ? 'Heavy/Light' : 'Linear'
}

function titleFor({
  routeMode,
  kind,
  progression,
}: {
  routeMode: 'create' | 'view' | 'edit'
  kind: ProgressionKind
  progression?: ProgressionDef
}): string {
  const kindPrefix = kind === 'heavyLight' ? `${kindLabel(kind)} ` : ''
  if (!progression) return `Add ${kindPrefix}Progression`
  if (routeMode === 'edit') return `Edit ${kindPrefix}Progression`
  return `${kindPrefix}Progression`
}

export function ProgressionBuilder({
  routeMode,
  resetKey,
  exercise,
  progression,
  kind,
}: Props) {
  const navigate = useNavigate()
  const exerciseId = idValue(exercise.id)
  const progressionId = progression ? idValue(progression.id) : null
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const form = useSaveProgressionForm({
    resetKey,
    exercise,
    progression,
    kind,
    initialMode: routeMode === 'view' ? 'view' : 'edit',
  })
  const { mutate, isPending, error, reset: resetSaveMutation } = useSaveProgression({
    onSuccess: () => navigate(`/exercises/${exerciseId}`),
  })

  useEffect(() => {
    resetSaveMutation()
  }, [resetKey, resetSaveMutation])

  const persistedSort = useProgressionSortOrder(progressionId)
  const sortOrder = progression ? persistedSort.sortOrder : form.sortOrder
  const setSortOrder = progression ? persistedSort.setSortOrder : form.setSortOrder
  const readOnly = form.mode === 'view'
  const title = titleFor({ routeMode, kind: form.kind, progression })

  function handleBack() {
    navigate(`/exercises/${exerciseId}`)
  }

  function handleEdit() {
    if (progressionId) navigate(`/progressions/${progressionId}/edit`)
    else form.enterEdit()
  }

  function handleCancel() {
    if (progressionId) navigate(`/progressions/${progressionId}`)
    else handleBack()
  }

  function handleSubmit() {
    if (!form.canSave) return
    mutate({
      name: form.name.trim(),
      exerciseId,
      body: form.buildBody(),
      progressionId: progressionId ?? undefined,
      initialSortOrder: progression ? undefined : form.sortOrder,
    })
  }

  return (
    <>
      <Stack gap="md">
        <ProgressionBuilderHeader
          title={title}
          subtitle={exercise.name}
          showActions={!!progression && form.mode === 'view'}
          onBack={handleBack}
          onEdit={handleEdit}
          onDelete={() => setDeleteConfirmOpen(true)}
        />

        {error && <Alert color="red">{error.message}</Alert>}

        <ProgressionBasicsSection form={form} readOnly={readOnly} />

        <ProgressionAxesSection exercise={exercise} form={form} readOnly={readOnly} />

        <ResistanceFieldset
          exercise={exercise}
          configs={form.configs}
          onChange={form.setConfigs}
          readOnly={readOnly}
        />

        <Fieldset legend="Row / column sort priority">
          <SortPriorityControl sortOrder={sortOrder} onChange={setSortOrder} readOnly={readOnly} />
        </Fieldset>

        <ProgressionRestFieldset
          kind={form.kind}
          readOnly={readOnly}
          linearRestBetweenSets={form.linearRestBetweenSets}
          setLinearRestBetweenSets={form.setLinearRestBetweenSets}
          heavyLightRestBetweenSets={form.heavyLightRestBetweenSets}
          setHeavyLightRestBetweenSets={form.setHeavyLightRestBetweenSets}
        />

        <ProgressionGridSection
          exercise={exercise}
          form={form}
          sortOrder={sortOrder}
          readOnly={readOnly}
        />

        {form.mode === 'edit' && (
          <Group gap="xs">
            {progression && (
              <Button variant="subtle" onClick={handleCancel} disabled={isPending}>
                Cancel
              </Button>
            )}
            <Button onClick={handleSubmit} loading={isPending} disabled={!form.canSave} style={{ flex: 1 }}>
              Save
            </Button>
          </Group>
        )}
      </Stack>

      {progression && (
        <DeleteProgressionModal
          progression={deleteConfirmOpen ? progression : null}
          exerciseId={exerciseId}
          onClose={() => setDeleteConfirmOpen(false)}
          onDeleted={handleBack}
        />
      )}
    </>
  )
}
