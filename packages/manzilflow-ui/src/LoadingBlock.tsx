import { Box, CircularProgress, Skeleton, Stack, Typography } from '@mui/material'

/** Centered spinner with an optional label, for whole-section loading. */
export function LoadingBlock({ label = 'Loading…', minHeight = 160 }: { label?: string; minHeight?: number }) {
  return (
    <Stack spacing={1.5} role="status" aria-live="polite" sx={{ minHeight, alignItems: 'center', justifyContent: 'center', color: 'text.secondary' }}>
      <CircularProgress size={26} />
      <Typography variant="body2">{label}</Typography>
    </Stack>
  )
}

/** Placeholder rows shaped like list items, so the layout does not jump when data arrives. */
export function SkeletonList({ rows = 3, height = 88 }: { rows?: number; height?: number }) {
  return (
    <Box aria-busy="true">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} variant="rounded" height={height} sx={{ mb: 1.5 }} />)}
    </Box>
  )
}
