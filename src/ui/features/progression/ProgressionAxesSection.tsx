import { Fieldset } from '@mantine/core'
import type { ExerciseDef } from '../../../domain'
import { ChipList } from './ChipList'
import type { useSaveProgressionForm } from './useSaveProgressionForm'

type ProgressionForm = ReturnType<typeof useSaveProgressionForm>

type Props = {
  exercise: ExerciseDef
  form: ProgressionForm
  readOnly: boolean
}

export function ProgressionAxesSection({ exercise, form, readOnly }: Props) {
  return (
    <>
      <Fieldset legend="Sets">
        <ChipList
          values={form.setsValues}
          onAdd={value => form.setSetsValues(prev => [...prev, value].sort((a, b) => a - b))}
          onRemove={value => form.setSetsValues(prev => prev.filter(sets => sets !== value))}
          inputMin={1}
          inputStep={1}
          placeholder="e.g. 3"
          readOnly={readOnly}
        />
      </Fieldset>

      <Fieldset legend={exercise.quantifierType === 'reps' ? 'Reps' : 'Seconds'}>
        <ChipList
          values={form.repValues}
          onAdd={value => form.setRepValues(prev => [...prev, value].sort((a, b) => a - b))}
          onRemove={value => form.setRepValues(prev => prev.filter(reps => reps !== value))}
          inputMin={1}
          inputStep={1}
          placeholder="e.g. 5"
          readOnly={readOnly}
        />
      </Fieldset>
    </>
  )
}
