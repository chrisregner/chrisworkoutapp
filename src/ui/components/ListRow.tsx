import type { ReactNode } from 'react'
import { Badge, Box, Group, Stack, Text, UnstyledButton } from '@mantine/core'

type ListRowProps = {
  title: string
  summary?: string
  badges?: readonly string[]
  trailing?: ReactNode
  onClick?: () => void
}

export function ListRow({ title, summary, badges = [], trailing, onClick }: ListRowProps) {
  const content = (
    <Group justify="space-between" align="center" wrap="nowrap">
      <Stack gap={4} miw={0}>
        <Group gap="xs" wrap="wrap">
          <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
            {title}
          </Text>
          {badges.map(badge => (
            <Badge key={badge} variant="light" size="sm">
              {badge}
            </Badge>
          ))}
        </Group>
        {summary && (
          <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
            {summary}
          </Text>
        )}
      </Stack>
      {trailing}
    </Group>
  )

  const rowStyle = {
    borderBottom: '1px solid var(--mantine-color-default-border)',
    minHeight: 64,
  }

  if (!onClick) {
    return (
      <Box w="100%" py="sm" style={rowStyle}>
        {content}
      </Box>
    )
  }

  return (
    <UnstyledButton
      aria-label={title}
      onClick={onClick}
      w="100%"
      py="sm"
      style={rowStyle}
    >
      {content}
    </UnstyledButton>
  )
}
