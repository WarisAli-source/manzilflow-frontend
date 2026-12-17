import { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { api } from '../api'
import { goStatusLabels, goVehicleLabels, money, type GoDriverOption, type GoFare, type GoOrder } from '../go'
import { formatDateTime } from '../utils'

function Fares({ token }: { token: string }) {
  const [fares, setFares] = useState<GoFare[]>([])
  const [error, setError] = useState('')
  const load = useCallback(() => { api.raw<GoFare[]>('GET', '/platform/go/fares', undefined, token).then(setFares).catch((e) => setError(e.message)) }, [token])
  useEffect(() => { load() }, [load])

  function edit(vehicleType: string, key: 'baseFare' | 'perKm' | 'minFare' | 'commissionPct', value: string) {
    setFares((list) => list.map((fare) => fare.vehicleType === vehicleType ? { ...fare, [key]: Number(value) } : fare))
  }
  async function save(fare: GoFare) {
    setError('')
    try { await api.raw('PUT', `/platform/go/fares/${fare.vehicleType}`, { baseFare: fare.baseFare, perKm: fare.perKm, minFare: fare.minFare, commissionPct: fare.commissionPct }, token); load() } catch (e) { setError(e instanceof Error ? e.message : 'Could not save') }
  }
  return (
    <Card><CardContent>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Fare rules (fare = max(minimum, base + per km × distance))</Typography>
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {fares.map((fare) => (
        <Stack key={fare.vehicleType} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 1, alignItems: { sm: 'center' } }}>
          <Typography sx={{ width: 110, fontWeight: 600 }}>{goVehicleLabels[fare.vehicleType] ?? fare.vehicleType}</Typography>
          <TextField size="small" type="number" label="Base ₹" value={fare.baseFare} onChange={(e) => edit(fare.vehicleType, 'baseFare', e.target.value)} />
          <TextField size="small" type="number" label="Per km ₹" value={fare.perKm} onChange={(e) => edit(fare.vehicleType, 'perKm', e.target.value)} />
          <TextField size="small" type="number" label="Minimum ₹" value={fare.minFare} onChange={(e) => edit(fare.vehicleType, 'minFare', e.target.value)} />
          <TextField size="small" type="number" label="Commission %" value={fare.commissionPct} onChange={(e) => edit(fare.vehicleType, 'commissionPct', e.target.value)} />
          <Button variant="outlined" onClick={() => void save(fare)}>Save</Button>
        </Stack>
      ))}
    </CardContent></Card>
  )
}

function OrderRow({ order, drivers, token, onChange }: { order: GoOrder; drivers: GoDriverOption[]; token: string; onChange: () => void }) {
  const [driverId, setDriverId] = useState('')
  const [error, setError] = useState('')
  const open = order.status === 'REQUESTED' || order.status === 'ASSIGNED' || order.status === 'PICKED_UP'
  async function assign() {
    setError('')
    try { await api.raw('POST', `/platform/go/orders/${order.id}/assign`, { driverId: Number(driverId) }, token); setDriverId(''); onChange() } catch (e) { setError(e instanceof Error ? e.message : 'Could not assign') }
  }
  async function cancel() {
    const reason = window.prompt('Reason for cancelling this order?')
    if (reason === null) return
    setError('')
    try { await api.raw('POST', `/platform/go/orders/${order.id}/cancel`, { reason }, token); onChange() } catch (e) { setError(e instanceof Error ? e.message : 'Could not cancel') }
  }
  return (
    <Card variant="outlined" sx={{ mb: 1.5 }}><CardContent>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography sx={{ fontWeight: 700 }}>#{order.id} · {goVehicleLabels[order.vehicleType] ?? order.vehicleType} · {money(order.fare)} · {order.distanceKm} km</Typography>
        <Chip size="small" color={order.status === 'REQUESTED' ? 'warning' : order.status === 'DELIVERED' ? 'success' : 'default'} label={goStatusLabels[order.status]} />
      </Stack>
      <Typography variant="body2">{order.pickupAddress} → {order.dropAddress}</Typography>
      <Typography variant="body2" color="text.secondary">Customer {order.customerPhone} · receiver {order.receiverName} {order.receiverPhone} · {formatDateTime(order.createdAt)}{order.driverName ? ` · driver ${order.driverName}` : ''}</Typography>
      {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
      {open && (
        <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
          <TextField select size="small" label={order.driverName ? 'Reassign driver' : 'Assign driver'} value={driverId} onChange={(e) => setDriverId(e.target.value)} sx={{ minWidth: 260 }}>
            {drivers.map((driver) => <MenuItem key={driver.id} value={String(driver.id)}>{driver.name} · {driver.phoneNumber} · {driver.company}</MenuItem>)}
          </TextField>
          <Button variant="contained" disabled={!driverId} onClick={() => void assign()}>{order.driverName ? 'Reassign' : 'Assign'}</Button>
          <Button color="error" onClick={() => void cancel()}>Cancel order</Button>
        </Stack>
      )}
    </CardContent></Card>
  )
}

export default function GoAdminPanel({ token }: { token: string }) {
  const [orders, setOrders] = useState<GoOrder[]>([])
  const [drivers, setDrivers] = useState<GoDriverOption[]>([])
  const [error, setError] = useState('')
  const load = useCallback(() => {
    api.raw<GoOrder[]>('GET', '/platform/go/orders', undefined, token).then(setOrders).catch((e) => setError(e.message))
    api.raw<GoDriverOption[]>('GET', '/platform/go/drivers', undefined, token).then(setDrivers).catch(() => undefined)
  }, [token])
  useEffect(() => {
    load()
    const timer = window.setInterval(load, 8000)
    return () => window.clearInterval(timer)
  }, [load])
  return (
    <Stack spacing={2}>
      <Typography variant="h5" sx={{ fontWeight: 800 }}>ManzilFlow Go orders</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <Fares token={token} />
      <Box>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Orders ({orders.filter((o) => o.status === 'REQUESTED').length} waiting for a driver)</Typography>
        {orders.length === 0 && <Typography color="text.secondary">No Go orders yet.</Typography>}
        {orders.map((order) => <OrderRow key={order.id} order={order} drivers={drivers} token={token} onChange={load} />)}
      </Box>
    </Stack>
  )
}
