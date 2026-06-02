import { Button, Group, NumberInput, Stack, Text } from '@mantine/core'
import { useId } from 'react'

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
  const errorId = useId()
  const label = (field: string) => (labelPrefix ? `${labelPrefix} ${field}` : field)
  const describedBy = error ? errorId : undefined

  return (
    <Stack gap="xs">
      <Group
        grow
        role="group"
        aria-label={labelPrefix ? `${labelPrefix} rest range` : 'Rest range'}
        aria-describedby={describedBy}
        aria-invalid={!!error}
      >
        <NumberInput
          label={label('Min')}
          min={1}
          step={1}
          allowDecimal={false}
          allowNegative={false}
          error={!!error}
          value={value.minSeconds}
          onChange={minSeconds => onChange({ ...value, minSeconds: String(minSeconds) })}
        />
        <NumberInput
          label={label('Default')}
          min={1}
          step={1}
          allowDecimal={false}
          allowNegative={false}
          error={!!error}
          value={value.defaultSeconds}
          onChange={defaultSeconds => onChange({ ...value, defaultSeconds: String(defaultSeconds) })}
        />
        <NumberInput
          label={label('Max')}
          min={1}
          step={1}
          allowDecimal={false}
          allowNegative={false}
          error={!!error}
          value={value.maxSeconds}
          onChange={maxSeconds => onChange({ ...value, maxSeconds: String(maxSeconds) })}
        />
      </Group>
      {error && <Text id={errorId} role="alert" c="red">{error}</Text>}
      <Button
        aria-label={labelPrefix ? `${labelPrefix} Set all from default` : undefined}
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
