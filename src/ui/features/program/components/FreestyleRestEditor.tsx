import { Button, Stack } from '@mantine/core'
import { RestRangeEditor } from '../../../components/RestRangeEditor'
import type { RestRangeFormValue } from '../../../components/RestRangeEditor'

type Props = {
  activityLabel: string
  value: RestRangeFormValue | null
  onChange: (value: RestRangeFormValue | null) => void
}

export function FreestyleRestEditor({ activityLabel, value, onChange }: Props) {
  if (!value) {
    return (
      <Button
        variant="subtle"
        size="xs"
        aria-label={`${activityLabel} add rest between sets`}
        onClick={() =>
          onChange({
            minSeconds: '',
            defaultSeconds: '',
            maxSeconds: '',
          })
        }
      >
        Add rest between sets
      </Button>
    )
  }

  return (
    <Stack gap="xs">
      <RestRangeEditor
        value={value}
        onChange={onChange}
        labelPrefix={`${activityLabel} freestyle rest`}
      />
      <Button
        variant="subtle"
        size="xs"
        aria-label={`${activityLabel} remove rest`}
        onClick={() => onChange(null)}
      >
        Remove rest
      </Button>
    </Stack>
  )
}
