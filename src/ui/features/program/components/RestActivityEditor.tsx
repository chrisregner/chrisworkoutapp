import { Group, Stack, Text, TextInput } from '@mantine/core'
import type { ReactNode } from 'react'
import { RestRangeEditor } from '../../../components/RestRangeEditor'
import type { RestActivityForm } from '../programFormTypes'

type Props = {
  activity: RestActivityForm
  activityLabel: string
  controls: ReactNode
  onChange: (updated: RestActivityForm) => void
}

export function RestActivityEditor({ activity, activityLabel, controls, onChange }: Props) {
  return (
    <Stack gap="xs" p="xs" style={{ border: '1px solid var(--mantine-color-default-border)', borderRadius: 8 }}>
      <Group justify="space-between" align="center">
        <Text size="xs" fw={500} c="dimmed">REST</Text>
        {controls}
      </Group>
      <RestRangeEditor
        value={activity.range}
        onChange={range => onChange({ ...activity, range })}
        labelPrefix={`${activityLabel} positional rest`}
      />
      <TextInput
        label="Label (optional)"
        size="xs"
        placeholder="e.g. Between sets"
        value={activity.label}
        onChange={e => onChange({ ...activity, label: e.currentTarget.value })}
      />
    </Stack>
  )
}
