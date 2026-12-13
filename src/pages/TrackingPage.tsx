import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, Stack, TextField, Typography,
} from '@mui/material'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded'
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded'
import { api, ApiError } from '../api'
import type { DriverLocation, TrackingInfo } from '../types'
import { LoadingState } from '../components/common'
import LiveMap, { type LiveMapPoint, type LiveMapRoute } from '../components/LiveMap'
import { formatDateTime, isLocationStale } from '../utils'

type Props = {
  initialNumber?: string
  onExit?: () => void
  mode: 'light' | 'dark'
  onToggleMode: () => void
}

const readable: Record<string, string> = {
  CREATED: 'Shipment created', ASSIGNED: 'Driver assigned', ACCEPTED: 'Assignment accepted',
  PICKED_UP: 'Picked up', IN_TRANSIT: 'In transit', OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
}

export default function TrackingPage({ initialNumber = '', onExit, mode, onToggleMode }: Props) {
  const [shipmentNumber, setShipmentNumber] = useState(initialNumber)
  const [tracking, setTracking] = useState<TrackingInfo | null>(null)
  const [locations, setLocations] = useState<DriverLocation[]>([])
  const [locationError, setLocationError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const track = useCallback(async (event: FormEvent<HTMLFormElement> | undefined, number: string) => {
    event?.preventDefault()
    const normalized = number.trim()
    if (!normalized) {
      setError('Enter your shipment number to track its progress.')
      return
    }

    setShipmentNumber(normalized)
    setLoading(true)
    setError('')
    setLocationError('')
    setTracking(null)
    setLocations([])
    try {
      const result = await api.tracking(normalized)
      setTracking(result)
      window.history.replaceState({}, '', `/track/${encodeURIComponent(normalized)}`)
      try {
        setLocations(await api.trackingLocations(normalized))
      } catch (caught) {
        setLocationError(caught instanceof ApiError ? caught.message : 'Location updates are temporarily unavailable.')
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to find this shipment.')
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshTracking = useCallback(async (number: string) => {
    try {
      const [result, locationUpdates] = await Promise.all([
        api.tracking(number),
        api.trackingLocations(number),
      ])
      setTracking(result)
      setLocations(locationUpdates)
      setLocationError('')
    } catch (caught) {
      setLocationError(caught instanceof ApiError ? caught.message : 'Location updates are temporarily unavailable.')
    }
  }, [])

  useEffect(() => {
    if (initialNumber) void Promise.resolve().then(() => track(undefined, initialNumber))
  }, [initialNumber, track])

  const activeTrackingNumber = tracking?.shipmentNumber
  useEffect(() => {
    if (!activeTrackingNumber) return
    const intervalId = window.setInterval(() => void refreshTracking(activeTrackingNumber), 15000)
    return () => window.clearInterval(intervalId)
  }, [activeTrackingNumber, refreshTracking])

  const mapPoints = useMemo<LiveMapPoint[]>(() => {
    const latest = tracking?.latestLocation ?? locations[0]
    if (!latest) return []
    return [{
      id: tracking?.shipmentNumber ?? 'shipment',
      title: tracking?.shipmentNumber ?? 'Driver location',
      subtitle: tracking ? readable[tracking.currentStatus] ?? tracking.currentStatus.replaceAll('_', ' ') : undefined,
      latitude: latest.latitude,
      longitude: latest.longitude,
      recordedAt: latest.recordedAt,
      estimatedArrivalAt: latest.estimatedArrivalAt,
      stale: isLocationStale(latest.recordedAt),
    }]
  }, [locations, tracking])

  const mapRoutes = useMemo<LiveMapRoute[]>(() => locations.length > 1
    ? [{ id: tracking?.shipmentNumber ?? 'shipment', positions: [...locations].reverse().map(({ latitude, longitude }) => [latitude, longitude]) }]
    : [], [locations, tracking?.shipmentNumber])

  return (
    <Box className="tracking-page">
      <Box className="tracking-topbar">
        <a href="/" className="brand-lockup tracking-brand"><span className="brand-mark"><LocalShippingRoundedIcon /></span><span>manzil<span className="brand-accent">flow</span></span></a>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Button aria-label={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`} onClick={onToggleMode}>
            {mode === 'light' ? <DarkModeRoundedIcon /> : <LightModeRoundedIcon />}
          </Button>
          {onExit && <Button onClick={onExit}>Company sign in</Button>}
        </Stack>
      </Box>
      <Box className="tracking-hero">
        <Typography className="auth-overline">MANZILFLOW SHIPMENT TRACKING</Typography>
        <Typography variant="h2" component="h1">Your delivery, <span>in view.</span></Typography>
        <Typography color="text.secondary">Enter your tracking number to see the latest progress on your delivery.</Typography>
        <Box component="form" className="tracking-search" onSubmit={(event) => void track(event, shipmentNumber)}>
          <TextField fullWidth aria-label="Shipment tracking number" placeholder="Enter shipment number" value={shipmentNumber} onChange={(event) => setShipmentNumber(event.target.value)} />
          <Button type="submit" variant="contained" size="large" disabled={loading} endIcon={<SearchRoundedIcon />}>Track shipment</Button>
        </Box>
        {error && <Alert severity="error" sx={{ mt: 2, maxWidth: 650, mx: 'auto', textAlign: 'left' }}>{error}</Alert>}
      </Box>
      {loading && <LoadingState label="Finding your shipment…" />}
      {tracking && (
        <Card className="tracking-result">
          <CardContent>
            <Box className="tracking-result-head">
              <Box><Typography className="eyebrow">TRACKING NUMBER</Typography><Typography variant="h5" sx={{ fontWeight: 700 }}>{tracking.shipmentNumber}</Typography></Box>
              <Box className="tracking-current"><span className="pulse-dot" /><Box><Typography variant="caption">CURRENT STATUS</Typography><Typography sx={{ fontWeight: 700 }}>{readable[tracking.currentStatus] ?? tracking.currentStatus.replaceAll('_', ' ')}</Typography></Box></Box>
            </Box>
            <Box className="tracking-route">
              <Box><Typography className="eyebrow">PICKUP LOCATION</Typography><Typography>{tracking.pickupLocation}</Typography></Box>
              <ArrowForwardRoundedIcon className="tracking-route-arrow" />
              <Box><Typography className="eyebrow">DELIVERY LOCATION</Typography><Typography>{tracking.deliveryLocation}</Typography></Box>
            </Box>
            {tracking.latestLocation && (
              <Box className="public-location-card">
                <Box>
                  <Typography className="eyebrow">LATEST DRIVER LOCATION</Typography>
                  <Typography sx={{ mt: 0.5, fontWeight: 650 }}>
                    {tracking.latestLocation.latitude.toFixed(5)}, {tracking.latestLocation.longitude.toFixed(5)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Updated {formatDateTime(tracking.latestLocation.recordedAt)}
                    {tracking.latestLocation.accuracyMeters !== null ? ` · Accuracy ±${Math.round(tracking.latestLocation.accuracyMeters)} m` : ''}
                  </Typography>
                </Box>
                {tracking.latestLocation.estimatedArrivalAt && (
                  <Box className="location-eta">
                    <Typography className="eyebrow">ESTIMATED ARRIVAL</Typography>
                    <Typography sx={{ mt: 0.5, fontWeight: 700 }}>{formatDateTime(tracking.latestLocation.estimatedArrivalAt)}</Typography>
                  </Box>
                )}
              </Box>
            )}
            {locationError && <Alert severity="warning" sx={{ mb: 2 }}>{locationError}</Alert>}
            <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Live shipment map</Typography>
              <LiveMap points={mapPoints} routes={mapRoutes} height={360} />
            </Box>
            {locations.length > 0 && (
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>Recent location updates</Typography>
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                  {locations.map((location, index) => (
                    <Chip key={`${location.recordedAt}-${index}`} size="small" variant="outlined" label={`${formatDateTime(location.recordedAt)} · ${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`} />
                  ))}
                </Stack>
              </Box>
            )}
            <Typography variant="h6" sx={{ mb: 2.5 }}>Delivery progress</Typography>
            {tracking.timeline.length === 0 ? <Typography color="text.secondary">Tracking updates will appear here as your shipment moves.</Typography> : (
              <Stack className="public-timeline">
                {tracking.timeline.map((item, index) => <Box className="timeline-item" key={`${item.changedAt}-${item.status}-${index}`}>
                  <span className={`timeline-dot ${item.status === tracking.currentStatus ? 'current' : ''}`} />
                  <Box className="timeline-content"><Typography sx={{ fontWeight: 650 }}>{readable[item.status] ?? item.status.replaceAll('_', ' ')}</Typography><Typography variant="body2" color="text.secondary">{formatDateTime(item.changedAt)}</Typography></Box>
                </Box>)}
              </Stack>
            )}
          </CardContent>
        </Card>
      )}
      <Typography className="tracking-footer">Powered by <strong>manzilflow</strong> · Clear deliveries, every mile.</Typography>
    </Box>
  )
}
