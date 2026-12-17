import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Chip, MenuItem, Rating, Snackbar, Stack, TextField, Typography } from '@mui/material'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import MyLocationRoundedIcon from '@mui/icons-material/MyLocationRounded'
import { api } from '../api'
import GoMap from '../components/GoMap'
import AddressSearch from '../components/AddressSearch'
import SoundToggle from '../components/SoundToggle'
import { playSound } from '../sound'
import { reversePlace } from '../places'
import { goStatusLabels, goVehicleLabels, money, type GoOrder, type GoQuoteLine } from '../go'
import { formatDateTime } from '../utils'

type Pin = { lat: number; lng: number } | null

function OrderDetail({ order, token, onChange, onOwnCancel }: { order: GoOrder; token: string; onChange: () => void; onOwnCancel: (orderId: number) => void }) {
  const [error, setError] = useState('')
  const active = order.status === 'REQUESTED' || order.status === 'ASSIGNED' || order.status === 'PICKED_UP'
  const driverPin = order.driverLat != null && order.driverLng != null ? { lat: order.driverLat, lng: order.driverLng } : null

  async function act(path: string, body?: unknown) {
    setError('')
    try {
      await api.raw('POST', path, body ?? {}, token)
      if (path.endsWith('/cancel')) {
        playSound('cancelled')
        onOwnCancel(order.id) // Don't chime again when the poll sees the change.
      } else {
        playSound('success')
      }
      onChange()
    } catch (e) {
      playSound('error')
      setError(e instanceof Error ? e.message : 'Action failed')
    }
  }

  return (
    <Card variant="outlined" sx={{ mb: 2 }}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography variant="h6">Order #{order.id} · {goVehicleLabels[order.vehicleType] ?? order.vehicleType}</Typography>
          <Chip color={order.status === 'DELIVERED' ? 'success' : order.status === 'CANCELLED' ? 'default' : 'primary'} label={goStatusLabels[order.status]} />
        </Stack>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        <Typography variant="body2">From: {order.pickupAddress}</Typography>
        <Typography variant="body2">To: {order.dropAddress} ({order.receiverName}, {order.receiverPhone})</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{order.distanceKm} km · {money(order.fare)} · pay {order.paymentMode.toLowerCase()} to the driver · {formatDateTime(order.createdAt)}</Typography>
        {active && (
          <>
            <GoMap pickup={{ lat: order.pickupLat, lng: order.pickupLng }} drop={{ lat: order.dropLat, lng: order.dropLng }} driver={order.status === 'DELIVERED' ? null : driverPin} height={260} />
            {order.driverName && <Typography sx={{ mt: 1 }}>Driver: <b>{order.driverName}</b> · {order.driverPhone}{driverPin ? '' : ' (location not shared yet)'}</Typography>}
            {order.deliveryCode && <Alert severity="info" sx={{ mt: 1 }}>Delivery code <b style={{ fontSize: 20, letterSpacing: 4 }}>{order.deliveryCode}</b>. Give it to the driver only when your parcel is handed over.</Alert>}
          </>
        )}
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, alignItems: 'center' }}>
          {(order.status === 'REQUESTED' || order.status === 'ASSIGNED') && <Button color="error" onClick={() => void act(`/go/orders/${order.id}/cancel`)}>Cancel order</Button>}
          {order.status === 'DELIVERED' && (order.rating
            ? <Typography variant="body2">You rated {order.rating}/5</Typography>
            : <><Typography variant="body2">Rate the driver</Typography><Rating onChange={(_, value) => value && void act(`/go/orders/${order.id}/rating`, { rating: value })} /></>)}
          {order.status === 'CANCELLED' && <Typography variant="body2" color="text.secondary">{order.cancelReason}</Typography>}
        </Stack>
      </CardContent>
    </Card>
  )
}

export default function GoCustomerPage({ token, onBack }: { token: string; onBack: () => void }) {
  const [orders, setOrders] = useState<GoOrder[]>([])
  const [pickup, setPickup] = useState<Pin>(null)
  const [drop, setDrop] = useState<Pin>(null)
  const [pickupAddress, setPickupAddress] = useState('')
  const [dropAddress, setDropAddress] = useState('')
  const [quote, setQuote] = useState<GoQuoteLine[]>([])
  const [vehicle, setVehicle] = useState('')
  const [item, setItem] = useState('')
  const [receiverName, setReceiverName] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [statusNotice, setStatusNotice] = useState('')
  const knownStatuses = useRef<Map<number, GoOrder['status']> | null>(null)

  const load = useCallback(async () => {
    try {
      const list = await api.raw<GoOrder[]>('GET', '/go/orders', undefined, token)
      if (knownStatuses.current === null) {
        // First load is a silent baseline; only later changes chime.
        knownStatuses.current = new Map(list.map((order) => [order.id, order.status]))
      } else {
        for (const order of list) {
          const previous = knownStatuses.current.get(order.id)
          if (previous && previous !== order.status) {
            playSound(order.status === 'DELIVERED' ? 'delivered' : order.status === 'CANCELLED' ? 'cancelled' : 'statusChange')
            setStatusNotice(`Order #${order.id}: ${goStatusLabels[order.status]}${order.driverName && order.status === 'ASSIGNED' ? ` (${order.driverName})` : ''}`)
          }
          knownStatuses.current.set(order.id, order.status)
        }
      }
      setOrders(list)
    } catch { /* keep the last list */ }
  }, [token])

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => void load(), 5000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [load])

  useEffect(() => {
    if (!pickup || !drop) return
    api.raw<GoQuoteLine[]>('POST', '/go/quote', { pickupLat: pickup.lat, pickupLng: pickup.lng, dropLat: drop.lat, dropLng: drop.lng }, token)
      .then((lines) => { setQuote(lines); setVehicle((current) => current || lines[0]?.vehicleType || '') })
      .catch(() => setQuote([]))
  }, [pickup, drop, token])

  function pickOnMap(lat: number, lng: number) {
    const pin = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }
    if (!pickup) {
      setPickup(pin)
      if (!pickupAddress.trim()) void reversePlace(pin.lat, pin.lng).then((name) => name && setPickupAddress((current) => current || name))
    } else if (!drop) {
      setDrop(pin)
      if (!dropAddress.trim()) void reversePlace(pin.lat, pin.lng).then((name) => name && setDropAddress((current) => current || name))
    }
  }

  function useMyLocation() {
    navigator.geolocation?.getCurrentPosition(
      (position) => setPickup({ lat: Number(position.coords.latitude.toFixed(6)), lng: Number(position.coords.longitude.toFixed(6)) }),
      () => setError('Could not read your location. Tap the map to set pickup instead.'),
    )
  }

  async function place() {
    setError('')
    if (!pickup || !drop) { setError('Tap the map to set pickup, then drop.'); return }
    if (!pickupAddress.trim() || !dropAddress.trim() || !receiverName.trim() || !receiverPhone.trim()) { setError('Fill the addresses and receiver details.'); return }
    setBusy(true)
    try {
      await api.raw('POST', '/go/orders', {
        vehicleType: vehicle, pickupAddress, pickupLat: pickup.lat, pickupLng: pickup.lng,
        dropAddress, dropLat: drop.lat, dropLng: drop.lng, itemDescription: item || undefined, receiverName, receiverPhone,
      }, token)
      setPickup(null); setDrop(null); setQuote([]); setVehicle(''); setItem(''); setPickupAddress(''); setDropAddress('')
      playSound('success')
      await load()
    } catch (e) {
      playSound('error')
      setError(e instanceof Error ? e.message : 'Could not place the order')
    } finally { setBusy(false) }
  }

  const lines = pickup && drop ? quote : []
  const chosen = lines.find((line) => line.vehicleType === vehicle)

  return (
    <Box sx={{ maxWidth: 760, mx: 'auto', p: 2 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Button startIcon={<ArrowBackRoundedIcon />} onClick={onBack} sx={{ mb: 1 }}>Back to my deliveries</Button>
        <SoundToggle />
      </Stack>
      <Typography variant="h5" sx={{ fontWeight: 800 }}>ManzilFlow Go</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>Send something across town today. Pick the two points on the map, choose a vehicle and book.</Typography>

      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{!pickup ? '1. Tap the map to set the pickup point' : !drop ? '2. Tap the map to set the drop point' : 'Pickup and drop set'}</Typography>
          <Box sx={{ my: 1 }}><GoMap pickup={pickup} drop={drop} onMapClick={pickOnMap} /></Box>
          <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
            <Button size="small" startIcon={<MyLocationRoundedIcon />} onClick={useMyLocation}>Use my location as pickup</Button>
            <Button size="small" onClick={() => { setPickup(null); setDrop(null); setQuote([]) }}>Reset pins</Button>
          </Stack>
          <Stack spacing={2}>
            <AddressSearch label="Pickup address (type and search, or tap the map)" value={pickupAddress} onChange={setPickupAddress} onPick={(place) => { setPickup({ lat: place.lat, lng: place.lng }); setPickupAddress(place.address) }} />
            <AddressSearch label="Drop address (type and search, or tap the map)" value={dropAddress} onChange={setDropAddress} onPick={(place) => { setDrop({ lat: place.lat, lng: place.lng }); setDropAddress(place.address) }} />
            {lines.length > 0 && (
              <TextField select label="Vehicle" value={vehicle} onChange={(e) => setVehicle(e.target.value)}>
                {lines.map((line) => <MenuItem key={line.vehicleType} value={line.vehicleType}>{goVehicleLabels[line.vehicleType] ?? line.vehicleType} · {money(line.fare)}</MenuItem>)}
              </TextField>
            )}
            <TextField label="What are you sending? (optional)" value={item} onChange={(e) => setItem(e.target.value)} />
            <TextField label="Receiver name" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} />
            <TextField label="Receiver phone" value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} />
            {error && <Alert severity="error">{error}</Alert>}
            <Button variant="contained" size="large" disabled={busy || !chosen} onClick={() => void place()}>
              {chosen ? `Book ${goVehicleLabels[chosen.vehicleType] ?? chosen.vehicleType} · ${money(chosen.fare)} (${chosen.distanceKm} km)` : 'Set pickup and drop to see the price'}
            </Button>
            <Typography variant="caption" color="text.secondary">Payment is cash to the driver. Price is an estimate from straight-line distance.</Typography>
          </Stack>
        </CardContent>
      </Card>

      <Typography variant="h6" sx={{ mb: 1 }}>Your Go orders</Typography>
      {orders.length === 0 && <Typography color="text.secondary">No orders yet.</Typography>}
      {orders.map((order) => <OrderDetail key={order.id} order={order} token={token} onChange={() => void load()} onOwnCancel={(id) => knownStatuses.current?.set(id, 'CANCELLED')} />)}
      <Snackbar
        open={Boolean(statusNotice)}
        autoHideDuration={7000}
        onClose={() => setStatusNotice('')}
        message={statusNotice}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  )
}
