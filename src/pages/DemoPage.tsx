import { Box, Button, Card, CardContent, Stack, Typography } from '@mui/material'

type Props = { onPick: (who: 'admin' | 'driver' | 'customer') => void; onExit: () => void }

const views = [
  { who: 'admin', title: 'Company admin', text: 'Dashboard, shipments, live dispatch map, invoices, concerns, drivers and vehicles.' },
  { who: 'driver', title: 'Driver', text: 'Assigned shipments, status updates and location sharing.' },
  { who: 'customer', title: 'Customer', text: 'Shipment timeline, delivery code, returns and concerns.' },
] as const

export default function DemoPage({ onPick, onExit }: Props) {
  return (
    <Box sx={{ maxWidth: 960, mx: 'auto', px: 2, py: 6, textAlign: 'center' }}>
      <Typography variant="h3" component="h1" sx={{ fontWeight: 800 }}>Explore ManzilFlow</Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 4 }}>No sign-in needed. Everything shown is sample data and nothing is saved.</Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        {views.map((view) => <Card key={view.who} sx={{ flex: 1 }}><CardContent>
          <Typography variant="h6">{view.title}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ my: 1.5, minHeight: 60 }}>{view.text}</Typography>
          <Button fullWidth variant="contained" onClick={() => onPick(view.who)}>View as {view.title.toLowerCase()}</Button>
        </CardContent></Card>)}
      </Stack>
      <Button sx={{ mt: 4 }} onClick={onExit}>Go to sign in</Button>
    </Box>
  )
}
