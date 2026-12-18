import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogContentText, DialogTitle, MenuItem, Snackbar, Stack, TextField, Typography,
} from '@mui/material'
import { api } from '../api'
import SoundToggle from '../components/SoundToggle'
import { goStatusLabels, goVehicleLabels, money, type GoDriverOption, type GoFare, type GoOrder } from '../go'
import { playSound, unlockAudio } from '../sound'
import { formatDateTime } from '../utils'
import { DataTable, ErrorState, SkeletonList, StatCard, useAsync, type Column } from '../ui'

type GoStats = { total: number; open: number; active: number; delivered: number; cancelled: number; onlineDrivers: number; revenue: number; commission: number; cancellationRate: number; last24h: number }

function StatsRow({ token }: { token: string }) {
  const { data, error } = useAsync(() => api.raw<GoStats>('GET', '/platform/go/stats', undefined, token), [token])
  if (error && !data) return <ErrorState message={`Stats unavailable: ${error}`} />
  if (!data) return <SkeletonList rows={1} height={72} />
  const tiles: [string, string][] = [
    ['Waiting', String(data.open)], ['In progress', String(data.active)], ['Delivered', String(data.delivered)],
    ['Cancelled', `${(data.cancellationRate * 100).toFixed(0)}%`], ['Online drivers', String(data.onlineDrivers)],
    ['Last 24 h', String(data.last24h)], ['Revenue', money(data.revenue)], ['Commission', money(data.commission)],
  ]
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 1.5 }}>
      {tiles.map(([label, value]) => <StatCard key={label} label={label} value={value} />)}
    </Box>
  )
}

type Promo = { id: number; code: string; percentOff: number; maxDiscount: number; active: boolean; expiresAt: string | null; usesLeft: number | null }

function Promos({ token }: { token: string }) {
  const { data, loading, error, reload } = useAsync(() => api.raw<Promo[]>('GET', '/platform/go/promos', undefined, token), [token])
  const [form, setForm] = useState({ code: '', percentOff: '10', maxDiscount: '50', usesLeft: '' })
  const [message, setMessage] = useState('')

  async function add() {
    setMessage('')
    try {
      await api.raw('POST', '/platform/go/promos', { code: form.code, percentOff: Number(form.percentOff), maxDiscount: Number(form.maxDiscount), usesLeft: form.usesLeft ? Number(form.usesLeft) : null }, token)
      setForm({ ...form, code: '' }); reload()
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not create the code') }
  }
  async function toggle(p: Promo) {
    try { await api.raw('POST', `/platform/go/promos/${p.id}/active`, { active: !p.active }, token); reload() } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not update') }
  }

  const columns: Column<Promo>[] = [
    { key: 'code', header: 'Code', sortValue: (p) => p.code, render: (p) => <b>{p.code}</b> },
    { key: 'off', header: 'Discount', render: (p) => `${p.percentOff}% up to ${money(p.maxDiscount)}` },
    { key: 'left', header: 'Uses left', render: (p) => (p.usesLeft ?? 'unlimited') },
    { key: 'state', header: 'State', render: (p) => <Chip size="small" color={p.active ? 'success' : 'default'} label={p.active ? 'Active' : 'Off'} /> },
    { key: 'act', header: '', render: (p) => <Button size="small" onClick={() => void toggle(p)}>{p.active ? 'Turn off' : 'Turn on'}</Button> },
  ]
  return (
    <Card><CardContent>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Promo codes</Typography>
      {(error || message) && <ErrorState message={message || error} onRetry={reload} />}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ my: 1 }}>
        <TextField size="small" label="Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
        <TextField size="small" label="% off" type="number" value={form.percentOff} onChange={(e) => setForm({ ...form, percentOff: e.target.value })} />
        <TextField size="small" label="Max ₹ off" type="number" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} />
        <TextField size="small" label="Total uses (optional)" type="number" value={form.usesLeft} onChange={(e) => setForm({ ...form, usesLeft: e.target.value })} />
        <Button variant="contained" disabled={form.code.length < 3} onClick={() => void add()}>Create</Button>
      </Stack>
      <DataTable columns={columns} rows={data ?? []} rowKey={(p) => p.id} loading={loading} emptyTitle="No promo codes yet" dense />
    </CardContent></Card>
  )
}

function exportOrdersCsv(orders: GoOrder[]) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = [['id', 'status', 'vehicle', 'pickup', 'drop', 'km', 'fare', 'driver', 'created'], ...orders.map((o) => [o.id, o.status, o.vehicleType, o.pickupAddress, o.dropAddress, o.distanceKm, o.fare, o.driverName ?? '', o.createdAt])]
  const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = 'go-orders.csv'; a.click()
  URL.revokeObjectURL(url)
}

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
    try {
      await api.raw('PUT', `/platform/go/fares/${fare.vehicleType}`, { baseFare: fare.baseFare, perKm: fare.perKm, minFare: fare.minFare, commissionPct: fare.commissionPct }, token)
      playSound('success')
      load()
    } catch (e) {
      playSound('error')
      setError(e instanceof Error ? e.message : 'Could not save')
    }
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

function driverOptionLabel(driver: GoDriverOption, currentDriverId: number | null | undefined): string {
  const parts = [driver.name, driver.phoneNumber, driver.company]
  if (driver.vehicleType) parts.push(goVehicleLabels[driver.vehicleType] ?? driver.vehicleType)
  if (driver.online !== undefined) parts.push(driver.online ? 'online' : 'offline')
  if (driver.busy) parts.push('busy')
  if (currentDriverId != null && driver.id === currentDriverId) parts.push('current driver')
  return parts.join(' · ')
}

function OrderRow({ order, drivers, driversError, token, onChange }: {
  order: GoOrder
  drivers: GoDriverOption[]
  driversError: string
  token: string
  onChange: () => void
}) {
  const [driverId, setDriverId] = useState('')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState<'assign' | 'cancel' | null>(null)
  const [confirmReassign, setConfirmReassign] = useState(false)
  const open = order.status === 'REQUESTED' || order.status === 'ASSIGNED' || order.status === 'PICKED_UP'
  const isReassign = Boolean(order.driverName)
  const chosenDriver = drivers.find((driver) => String(driver.id) === driverId)

  async function assign() {
    setConfirmReassign(false)
    setError('')
    setFeedback('')
    setBusy('assign')
    void unlockAudio()
    try {
      await api.raw('POST', `/platform/go/orders/${order.id}/assign`, { driverId: Number(driverId) }, token)
      playSound('success')
      setFeedback(isReassign
        ? `Order #${order.id} reassigned to ${chosenDriver?.name ?? 'the new driver'}.`
        : `Order #${order.id} assigned to ${chosenDriver?.name ?? 'the driver'}.`)
      setDriverId('')
      onChange()
    } catch (e) {
      playSound('error')
      setError(e instanceof Error ? e.message : 'Could not assign')
    } finally {
      setBusy(null)
    }
  }

  function requestAssign() {
    // Reassigning after pickup is disruptive: the parcel is physically with
    // the current driver and the delivery code changes, so confirm first.
    if (order.status === 'PICKED_UP' && isReassign) setConfirmReassign(true)
    else void assign()
  }

  async function cancel() {
    const reason = window.prompt('Reason for cancelling this order?')
    if (reason === null) return
    setError('')
    setFeedback('')
    setBusy('cancel')
    void unlockAudio()
    try {
      await api.raw('POST', `/platform/go/orders/${order.id}/cancel`, { reason }, token)
      playSound('cancelled')
      setFeedback(`Order #${order.id} cancelled.`)
      onChange()
    } catch (e) {
      playSound('error')
      setError(e instanceof Error ? e.message : 'Could not cancel')
    } finally {
      setBusy(null)
    }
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
      {feedback && <Alert severity="success" sx={{ mt: 1 }} onClose={() => setFeedback('')}>{feedback}</Alert>}
      {open && (
        <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap' }}>
          <TextField
            select
            size="small"
            label={isReassign ? 'Reassign driver' : 'Assign driver'}
            value={driverId}
            onChange={(e) => setDriverId(e.target.value)}
            disabled={busy !== null || drivers.length === 0}
            helperText={driversError ? 'Driver list failed to load — retry above.' : drivers.length === 0 ? 'No drivers available.' : undefined}
            sx={{ minWidth: 300 }}
          >
            {drivers.map((driver) => (
              <MenuItem
                key={driver.id}
                value={String(driver.id)}
                disabled={order.driverId != null && driver.id === order.driverId}
              >
                {driverOptionLabel(driver, order.driverId)}
              </MenuItem>
            ))}
          </TextField>
          <Button variant="contained" disabled={!driverId || busy !== null} onClick={requestAssign}>
            {busy === 'assign' ? <CircularProgress size={20} color="inherit" /> : isReassign ? 'Reassign' : 'Assign'}
          </Button>
          <Button color="error" disabled={busy !== null} onClick={() => void cancel()}>
            {busy === 'cancel' ? <CircularProgress size={20} color="inherit" /> : 'Cancel order'}
          </Button>
        </Stack>
      )}
      <Dialog open={confirmReassign} onClose={() => setConfirmReassign(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Reassign a picked-up order?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Order #{order.id} has already been picked up, so the parcel is physically with{' '}
            <b>{order.driverName}</b>. Reassigning to <b>{chosenDriver?.name ?? 'another driver'}</b> changes
            the delivery code, and the new driver will need to collect the parcel from{' '}
            {order.driverName} before delivering it. Make sure both drivers know about the handover.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button variant="outlined" onClick={() => setConfirmReassign(false)}>Keep current driver</Button>
          <Button variant="contained" color="warning" onClick={() => void assign()}>Reassign anyway</Button>
        </DialogActions>
      </Dialog>
    </CardContent></Card>
  )
}

export default function GoAdminPanel({ token }: { token: string }) {
  const [orders, setOrders] = useState<GoOrder[]>([])
  const [drivers, setDrivers] = useState<GoDriverOption[]>([])
  const [error, setError] = useState('')
  const [driversError, setDriversError] = useState('')
  const [newOrderNotice, setNewOrderNotice] = useState('')
  const knownRequestedIds = useRef<Set<number> | null>(null)

  const loadOrders = useCallback(() => {
    api.raw<GoOrder[]>('GET', '/platform/go/orders', undefined, token)
      .then((list) => {
        setOrders(list)
        const requested = list.filter((order) => order.status === 'REQUESTED')
        if (knownRequestedIds.current === null) {
          // First load is a silent baseline: orders already waiting don't ring.
          knownRequestedIds.current = new Set(requested.map((order) => order.id))
        } else {
          const fresh = requested.filter((order) => !knownRequestedIds.current?.has(order.id))
          if (fresh.length > 0) {
            playSound('newRequest')
            setNewOrderNotice(fresh.length === 1
              ? `New Go order #${fresh[0].id} is waiting for a driver.`
              : `${fresh.length} new Go orders are waiting for a driver.`)
          }
          knownRequestedIds.current = new Set(requested.map((order) => order.id))
        }
      })
      .catch((e) => setError(e.message))
  }, [token])

  const loadDrivers = useCallback(() => {
    api.raw<GoDriverOption[]>('GET', '/platform/go/drivers', undefined, token)
      .then((list) => {
        setDrivers(list)
        setDriversError('')
      })
      .catch((e) => setDriversError(e instanceof Error ? e.message : 'Could not load drivers.'))
  }, [token])

  const load = useCallback(() => {
    loadOrders()
    loadDrivers()
  }, [loadOrders, loadDrivers])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 8000)
    return () => window.clearInterval(timer)
  }, [load])

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h5" sx={{ fontWeight: 800 }}>ManzilFlow Go orders</Typography>
        <SoundToggle />
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {driversError && (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={loadDrivers}>Retry</Button>}
        >
          Could not load the driver list, so assigning is unavailable: {driversError}
        </Alert>
      )}
      <StatsRow token={token} />
      <Fares token={token} />
      <Promos token={token} />
      <Box>
        <Button size="small" sx={{ float: 'right' }} onClick={() => exportOrdersCsv(orders)}>Export CSV</Button>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Orders ({orders.filter((o) => o.status === 'REQUESTED').length} waiting for a driver)</Typography>
        {orders.length === 0 && <Typography color="text.secondary">No Go orders yet.</Typography>}
        {orders.map((order) => (
          <OrderRow
            key={order.id}
            order={order}
            drivers={drivers}
            driversError={driversError}
            token={token}
            onChange={load}
          />
        ))}
      </Box>
      <Snackbar
        open={Boolean(newOrderNotice)}
        autoHideDuration={8000}
        onClose={() => setNewOrderNotice('')}
        message={newOrderNotice}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Stack>
  )
}
