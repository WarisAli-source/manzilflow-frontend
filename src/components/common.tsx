import { Alert, Box, Button, Chip, CircularProgress, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { PaymentStatus, ShipmentStatus } from '../types'

const shipmentStatusColors: Record<ShipmentStatus, 'default' | 'info' | 'warning' | 'success' | 'error'> = {
  CREATED: 'default',
  ASSIGNED: 'info',
  ACCEPTED: 'info',
  PICKED_UP: 'warning',
  IN_TRANSIT: 'warning',
  OUT_FOR_DELIVERY: 'warning',
  DELIVERED: 'success',
  CANCELLED: 'error',
}

const paymentStatusColors: Record<PaymentStatus, 'warning' | 'success' | 'error' | 'info'> = {
  PENDING: 'warning',
  PARTIALLY_PAID: 'info',
  PAID: 'success',
  OVERDUE: 'error',
}

export function StatusChip({ status }: { status: ShipmentStatus | PaymentStatus }) {
  const color = status in shipmentStatusColors
    ? shipmentStatusColors[status as ShipmentStatus]
    : paymentStatusColors[status as PaymentStatus]
  return <Chip size="small" label={status.replaceAll('_', ' ')} color={color} variant={color === 'default' ? 'outlined' : 'filled'} />
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <Stack className="page-header" direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' } }}>
      <Box>
        {eyebrow && <Typography className="eyebrow">{eyebrow}</Typography>}
        <Typography variant="h4" component="h1" className="page-title">{title}</Typography>
        {description && <Typography color="text.secondary" sx={{ mt: 0.6 }}>{description}</Typography>}
      </Box>
      {action && <Box sx={{ flexShrink: 0 }}>{action}</Box>}
    </Stack>
  )
}

export function LoadingState({ label = 'Loading your workspace…' }: { label?: string }) {
  return (
    <Stack spacing={2} sx={{ minHeight: 230, color: 'text.secondary', alignItems: 'center', justifyContent: 'center' }}>
      <CircularProgress size={28} />
      <Typography variant="body2">{label}</Typography>
    </Stack>
  )
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <Alert severity="error" action={retry ? <Button color="inherit" size="small" onClick={retry}>Try again</Button> : undefined}>
      {message}
    </Alert>
  )
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <Stack spacing={1.2} sx={{ minHeight: 230, px: 2, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <Box className="empty-icon"><span aria-hidden="true">⌁</span></Box>
      <Typography variant="h6">{title}</Typography>
      <Typography color="text.secondary" variant="body2" sx={{ maxWidth: 420 }}>{description}</Typography>
      {action}
    </Stack>
  )
}

