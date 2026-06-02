import { ActionIcon, Group } from '@mantine/core'
import { IconChevronDown, IconChevronUp, IconTrash } from '@tabler/icons-react'
import type { ActivityForm } from '../programFormTypes'
import { ExerciseActivityEditor } from './ExerciseActivityEditor'
import { RestActivityEditor } from './RestActivityEditor'

type Props = {
  activity: ActivityForm
  activityLabel: string
  isFirst: boolean
  isLast: boolean
  onChange: (updated: ActivityForm) => void
  onRemove: () => void
  onMoveUp: () => void
  onMoveDown: () => void
}

export function ActivityEditor({
  activity,
  activityLabel,
  isFirst,
  isLast,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
}: Props) {
  const controls = (
    <Group gap={4} wrap="nowrap">
      <ActionIcon
        variant="subtle"
        size="sm"
        onClick={onMoveUp}
        disabled={isFirst}
        aria-label="Move activity up"
      >
        <IconChevronUp size={14} />
      </ActionIcon>
      <ActionIcon
        variant="subtle"
        size="sm"
        onClick={onMoveDown}
        disabled={isLast}
        aria-label="Move activity down"
      >
        <IconChevronDown size={14} />
      </ActionIcon>
      <ActionIcon
        variant="subtle"
        size="sm"
        color="red"
        onClick={onRemove}
        aria-label="Remove activity"
      >
        <IconTrash size={14} />
      </ActionIcon>
    </Group>
  )

  if (activity.kind === 'rest') {
    return (
      <RestActivityEditor
        activity={activity}
        activityLabel={activityLabel}
        controls={controls}
        onChange={onChange}
      />
    )
  }

  return (
    <ExerciseActivityEditor
      activity={activity}
      activityLabel={activityLabel}
      controls={controls}
      onChange={onChange}
    />
  )
}
