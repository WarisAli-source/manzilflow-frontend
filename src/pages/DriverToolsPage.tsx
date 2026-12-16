import { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { api } from '../api'
import type { AuthUser } from '../types'

type ShipmentLite = { id: number; shipmentNumber: string; customerName: string; deliveryAddress: string; status: string }
type Cod = { id: number; shipmentNumber: string; amount: number }
const reasons = ['NOT_HOME', 'WRONG_ADDRESS', 'PHONE_UNREACHABLE', 'REFUSED', 'RESCHEDULE_REQUESTED', 'OTHER']
const msg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

export default function DriverToolsPage({ user }: { user: AuthUser }) {
  const token = user.accessToken
  const [shipments, setShipments] = useState<ShipmentLite[]>([])
  const [hand, setHand] = useState<Cod[]>([])
  const [shipmentId, setShipmentId] = useState('')
  const [reason, setReason] = useState('NOT_HOME')
  const [note, setNote] = useState('')
  const [retryOn, setRetryOn] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api.raw<{ content: ShipmentLite[] }>('GET', '/shipments?size=100', undefined, token)
      .then((page) => setShipments(page.content.filter((s) => s.status === 'OUT_FOR_DELIVERY' || s.status === 'IN_TRANSIT'))).catch((e) => setError(msg(e)))
    api.raw<Cod[]>('GET', '/cod/mine', undefined, token).then(setHand).catch(() => undefined)
  }, [token])
  useEffect(() => { const first = window.setTimeout(load, 0); return () => window.clearTimeout(first) }, [load])

  async function run(path: string, body: unknown, done: string) {
    setError(''); setMessage('')
    try { await api.raw('POST', path, body, token); setMessage(done); load() } catch (e) { setError(msg(e)) }
  }

  const total = hand.reduce((sum, row) => sum + row.amount, 0)
  return <Box>
    <Typography variant="h5" sx={{ fontWeight: 800, mb: 0.5 }}>Delivery tools</Typography>
    <Typography color="text.secondary" sx={{ mb: 2 }}>Report a delivery you could not complete, or record cash on delivery that you collected.</Typography>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {message && <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert>}
    <Card variant="outlined" sx={{ mb: 2 }}><CardContent>
      <Stack spacing={1.5}>
        <TextField select label="Shipment (out for delivery)" value={shipmentId} onChange={(e) => setShipmentId(e.target.value)}>
          {shipments.map((s) => <MenuItem key={s.id} value={String(s.id)}>{s.shipmentNumber} · {s.customerName} · {s.deliveryAddress}</MenuItem>)}
        </TextField>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Could not deliver</Typography>
        <TextField select label="Reason" value={reason} onChange={(e) => setReason(e.target.value)}>
          {reasons.map((r) => <MenuItem key={r} value={r}>{r.replaceAll('_', ' ').toLowerCase()}</MenuItem>)}
        </TextField>
        <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <TextField type="date" label="Try again on (optional)" value={retryOn} onChange={(e) => setRetryOn(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <Stack direction="row" spacing={1}>
          <Button variant="contained" color="warning" disabled={!shipmentId} onClick={() => void run(`/shipments/${shipmentId}/failed-attempt`, { reason, note: note || undefined, reattemptOn: retryOn || undefined }, 'Failed attempt reported.')}>Report failed attempt</Button>
          <Button variant="outlined" disabled={!shipmentId} onClick={() => void run(`/cod/shipments/${shipmentId}/collect`, {}, 'Cash on delivery marked as collected.')}>Cash collected</Button>
        </Stack>
      </Stack>
    </CardContent></Card>
    <Alert severity="info">Cash you hold and have not handed to the office: <b>₹{total.toFixed(2)}</b>{hand.length ? ` (${hand.map((h) => h.shipmentNumber).join(', ')})` : ''}</Alert>
  </Box>
}
