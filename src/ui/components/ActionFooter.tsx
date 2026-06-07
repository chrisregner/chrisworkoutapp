import type { ReactNode } from 'react'
import { Group, Paper } from '@mantine/core'

type ActionFooterProps = {
  children: ReactNode
}

export function ActionFooter({ children }: ActionFooterProps) {
  return (
    <Paper
      component="footer"
      withBorder
      p="md"
      mx="calc(var(--mantine-spacing-md) * -1)"
      radius={0}
      style={{
        position: 'sticky',
        bottom: 64,
        zIndex: 10,
      }}
    >
      <Group justify="flex-end">{children}</Group>
    </Paper>
  )
}
