import {
  Alert,
  Button,
  Stack,
  TextInput,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { useSaveExercise } from './useSaveExercise'
import { useEquipmentList } from '../equipment/useEquipmentList'
import { CountingSection } from './CountingSection'
import { EquipmentSection } from './EquipmentSection'
import { idValue } from '../../boundaries/domainValues'
import type { ExerciseDef, QuantifierType } from '../../../domain'

export type SaveExerciseFormValues = {
  name: string
  description: string
  quantifierType: QuantifierType
  equipmentId: string | null
  shouldCombineResistance: boolean
}

type Props = {
  exercise?: ExerciseDef
  submitLabel: string
  onSaved: (exerciseId?: string) => void
}

function buildInitialValues(exercise?: ExerciseDef): SaveExerciseFormValues {
  if (exercise) {
    return {
      name: exercise.name,
      description: exercise.description ?? '',
      quantifierType: exercise.quantifierType,
      equipmentId: exercise.equipment ? idValue(exercise.equipment.id) : null,
      shouldCombineResistance: exercise.shouldCombineResistance,
    }
  }
  return {
    name: '',
    description: '',
    quantifierType: 'reps',
    equipmentId: null,
    shouldCombineResistance: false,
  }
}

export function ExerciseForm({ exercise, submitLabel, onSaved }: Props) {
  const { data: equipmentList = [] } = useEquipmentList()

  const form = useForm<SaveExerciseFormValues>({
    mode: 'controlled',
    initialValues: buildInitialValues(exercise),
    validate: {
      name: (v: string) => (v.trim() ? null : 'Name required'),
    },
  })

  const { mutate, isPending: loading, error } = useSaveExercise({
    onSuccess: () => onSaved(exercise ? idValue(exercise.id) : undefined),
  })

  function handleSubmit(values: SaveExerciseFormValues) {
    const input = {
      name: values.name.trim(),
      description: values.description.trim() || undefined,
      quantifierType: values.quantifierType,
      equipmentId: values.equipmentId,
      shouldCombineResistance: values.shouldCombineResistance,
    }

    if (exercise) {
      mutate({ mode: 'update', id: idValue(exercise.id), input })
    } else {
      mutate({ mode: 'create', input })
    }
  }

  const values = form.getValues()
  const selectedEquipment = equipmentList.find(e => idValue(e.id) === values.equipmentId) ?? null

  function handleEquipmentChange(id: string | null) {
    form.setFieldValue('equipmentId', id)
    if (!id || !(equipmentList.find(e => idValue(e.id) === id)?.isCombinable)) {
      form.setFieldValue('shouldCombineResistance', false)
    }
  }

  const equipmentSelectData = equipmentList.map(e => ({ value: idValue(e.id), label: e.name }))

  return (
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <Stack gap="md">
        {error && <Alert color="red">{error.message}</Alert>}

        <TextInput label="Name" placeholder="e.g. Romanian Deadlift" {...form.getInputProps('name')} />

        <TextInput label="Notes" placeholder="Optional" {...form.getInputProps('description')} />

        <CountingSection form={form} />

        <EquipmentSection
          form={form}
          equipmentId={values.equipmentId}
          equipmentSelectData={equipmentSelectData}
          selectedEquipment={selectedEquipment}
          onEquipmentChange={handleEquipmentChange}
        />

        <Button type="submit" loading={loading} mt="sm">
          {submitLabel}
        </Button>
      </Stack>
    </form>
  )
}
