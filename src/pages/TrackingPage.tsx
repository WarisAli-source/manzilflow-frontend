import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Stack, TextField, Typography,
} from '@mui/material'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded'
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded'
import { api, ApiError } from '../api'
import type { TrackingInfo } from '../types'
import { LoadingState } from '../components/common'
import { formatDateTime } from '../utils'

type Props = {
  initialNumber?: string
  onExit?: () => void
  mode: 'light' | 'dark'
  onToggleMode: () => void
  /** Rendered inside the company workspace: no public header and no URL changes. */
  embedded?: boolean
}

const readable: Record<string, string> = {
  CREATED: 'Shipment created', ASSIGNED: 'Driver assigned', ACCEPTED: 'Assignment accepted',
  PICKED_UP: 'Picked up', IN_TRANSIT: 'In transit', OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
}

export default function TrackingPage({ initialNumber = '', onExit, mode, onToggleMode, embedded = false }: Props) {
  const [shipmentNumber, setShipmentNumber] = useState(initialNumber)
  const [tracking, setTracking] = useState<TrackingInfo | null>(null)
  const [refreshError, setRefreshError] = useState('')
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
    setTracking(null)
    setRefreshError('')
    try {
      const result = await api.tracking(normalized)
      setTracking(result)
      if (!embedded) window.history.replaceState({}, '', `/track/${encodeURIComponent(normalized)}`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to find this shipment.')
    } finally {
      setLoading(false)
    }
  }, [embedded])

  const refreshTracking = useCallback(async (number: string) => {
    try {
      setTracking(await api.tracking(number))
      setRefreshError('')
    } catch (caught) {
      setRefreshError(caught instanceof ApiError ? caught.message : 'Status updates are temporarily unavailable.')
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

  return (
    <Box className={embedded ? 'tracking-page tracking-embedded' : 'tracking-page'}>
      {!embedded && <Box className="tracking-topbar">
        <a href="/" className="brand-lockup tracking-brand"><span className="brand-mark"><LocalShippingRoundedIcon /></span><span>manzil<span className="brand-accent">flow</span></span></a>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Button aria-label={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`} onClick={onToggleMode}>
            {mode === 'light' ? <DarkModeRoundedIcon /> : <LightModeRoundedIcon />}
          </Button>
          {onExit && <Button onClick={onExit}>Company sign in</Button>}
        </Stack>
      </Box>}
      <Box className="tracking-hero">
        {embedded ? <Typography variant="h4" component="h1">Track a shipment</Typography> : <>
          <Typography className="auth-overline">MANZILFLOW SHIPMENT TRACKING</Typography>
          <Typography variant="h2" component="h1">Your delivery, <span>in view.</span></Typography>
          <Typography color="text.secondary">Enter your tracking number to see the latest progress on your delivery.</Typography>
        </>}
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
            {tracking.companyName && <Typography variant="body2" sx={{ mb: 1, fontWeight: 700, color: tracking.brandColor ?? 'inherit' }}>{tracking.companyName}</Typography>}
            <Box className="tracking-result-head">
              <Box><Typography className="eyebrow">TRACKING NUMBER</Typography><Typography variant="h5" sx={{ fontWeight: 700 }}>{tracking.shipmentNumber}</Typography></Box>
              <Box className="tracking-current"><span className="pulse-dot" /><Box><Typography variant="caption">CURRENT STATUS</Typography><Typography sx={{ fontWeight: 700 }}>{readable[tracking.currentStatus] ?? tracking.currentStatus.replaceAll('_', ' ')}</Typography></Box></Box>
            </Box>
            <Box className="tracking-route">
              <Box><Typography className="eyebrow">PICKUP LOCATION</Typography><Typography>{tracking.pickupLocation}</Typography></Box>
              <ArrowForwardRoundedIcon className="tracking-route-arrow" />
              <Box><Typography className="eyebrow">DELIVERY LOCATION</Typography><Typography>{tracking.deliveryLocation}</Typography></Box>
            </Box>
            {refreshError && <Alert severity="warning" sx={{ mb: 2 }}>{refreshError}</Alert>}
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
      {!embedded && <Typography className="tracking-footer">Powered by <strong>manzilflow</strong> · Clear deliveries, every mile.</Typography>}
    </Box>
  )
}
