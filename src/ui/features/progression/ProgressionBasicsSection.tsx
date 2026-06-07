import { TextInput } from '@mantine/core'
import type { useSaveProgressionForm } from './useSaveProgressionForm'

type ProgressionForm = ReturnType<typeof useSaveProgressionForm>

type Props = {
  form: ProgressionForm
  readOnly: boolean
}

export function ProgressionBasicsSection({ form, readOnly }: Props) {
  return (
    <TextInput
      label="Name"
      placeholder="e.g. Linear A"
      value={form.name}
      onChange={event => form.setName(event.currentTarget.value)}
      readOnly={readOnly}
    />
  )
}
