import type { ReactNode } from 'react'
import { Box, Typography } from '@mui/material'

export function EmptyState({ title, hint, action, icon }: { title: string; hint?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <Box sx={{ textAlign: 'center', py: 5, px: 2, color: 'text.secondary' }}>
      {icon && <Box sx={{ fontSize: 40, mb: 1, display: 'flex', justifyContent: 'center' }}>{icon}</Box>}
      <Typography sx={{ fontWeight: 700, color: 'text.primary' }}>{title}</Typography>
      {hint && <Typography variant="body2" sx={{ mt: 0.5 }}>{hint}</Typography>}
      {action && <Box sx={{ mt: 2 }}>{action}</Box>}
    </Box>
  )
}
