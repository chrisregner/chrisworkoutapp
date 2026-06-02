import { Button, Group, NumberInput, Stack, Text } from '@mantine/core'

export type RestRangeFormValue = {
  minSeconds: string
  defaultSeconds: string
  maxSeconds: string
}

export function restRangeFormError(value: RestRangeFormValue): string | undefined {
  const min = Number(value.minSeconds)
  const defaultSeconds = Number(value.defaultSeconds)
  const max = Number(value.maxSeconds)

  if (!Number.isInteger(min) || min <= 0) return 'Min must be a positive integer'
  if (!Number.isInteger(defaultSeconds) || defaultSeconds <= 0) {
    return 'Default must be a positive integer'
  }
  if (!Number.isInteger(max) || max <= 0) return 'Max must be a positive integer'
  if (min > defaultSeconds) return 'Min must be less than or equal to default'
  if (defaultSeconds > max) return 'Default must be less than or equal to max'
  return undefined
}

type Props = {
  value: RestRangeFormValue
  onChange: (value: RestRangeFormValue) => void
  labelPrefix?: string
}

export function RestRangeEditor({ value, onChange, labelPrefix }: Props) {
  const error = restRangeFormError(value)
  const label = (field: string) => (labelPrefix ? `${labelPrefix} ${field}` : field)

  return (
    <Stack gap="xs">
      <Group grow>
        <NumberInput
          label={label('Min')}
          min={1}
          step={1}
          value={value.minSeconds}
          onChange={minSeconds => onChange({ ...value, minSeconds: String(minSeconds) })}
        />
        <NumberInput
          label={label('Default')}
          min={1}
          step={1}
          value={value.defaultSeconds}
          onChange={defaultSeconds => onChange({ ...value, defaultSeconds: String(defaultSeconds) })}
        />
        <NumberInput
          label={label('Max')}
          min={1}
          step={1}
          value={value.maxSeconds}
          onChange={maxSeconds => onChange({ ...value, maxSeconds: String(maxSeconds) })}
        />
      </Group>
      {error && <Text c="red">{error}</Text>}
      <Button
        onClick={() =>
          onChange({
            minSeconds: value.defaultSeconds,
            defaultSeconds: value.defaultSeconds,
            maxSeconds: value.defaultSeconds,
          })
        }
      >
        Set all from default
      </Button>
    </Stack>
  )
}
