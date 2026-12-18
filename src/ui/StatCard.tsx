import { Box, Typography } from '@mui/material'

/** A small number-with-caption tile. Lay several out with a CSS grid or a flex row. */
export function StatCard({ label, value, align = 'center' }: { label: string; value: string; align?: 'center' | 'left' }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0, p: 1.5, borderRadius: 3, bgcolor: 'action.hover', textAlign: align }}>
      <Typography sx={{ fontWeight: 800 }} noWrap>{value}</Typography>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
    </Box>
  )
}
