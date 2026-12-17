import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, FormControlLabel, Stack,
  Switch, TextField, Typography,
} from '@mui/material'
import PlaceRoundedIcon from '@mui/icons-material/PlaceRounded'
import { api } from '../api'
import type { AuthUser } from '../types'
import GoMap from '../components/GoMap'
import { goStatusLabels, goVehicleLabels, money, type AvailableJob, type GoOrder } from '../go'
import { useGoDriver } from '../goDriverContext'
import { audioReady, isSoundMuted, playSound, unlockAudio } from '../sound'

function RequestCard({ job, accepting, onAccept }: { job: AvailableJob; accepting: boolean; onAccept: () => void }) {
  return (
    <Card variant="outlined" sx={{ mb: 2, borderColor: 'primary.main' }}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="h6">Request #{job.id} · {goVehicleLabels[job.vehicleType] ?? job.vehicleType}</Typography>
          <Chip color="warning" label="Open request" />
        </Stack>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', mt: 1, flexWrap: 'wrap' }}>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{money(job.youEarn)}</Typography>
          <Typography variant="body2" color="text.secondary">
            you earn · fare {money(job.fare)} · pay {job.paymentMode.toLowerCase()}
            {job.pickupDistanceKm != null ? ` · pickup ${job.pickupDistanceKm} km away` : ''} · trip {job.distanceKm} km
            {job.itemDescription ? ` · ${job.itemDescription}` : ''}
          </Typography>
        </Stack>
        <Typography variant="body2" sx={{ mt: 1 }}>
          <PlaceRoundedIcon fontSize="small" color="success" sx={{ verticalAlign: 'middle', mr: 0.5 }} />Pickup: {job.pickupAddress}
        </Typography>
        <Typography variant="body2">
          <PlaceRoundedIcon fontSize="small" color="error" sx={{ verticalAlign: 'middle', mr: 0.5 }} />Drop: {job.dropAddress}
        </Typography>
        <Button
          variant="contained"
          size="large"
          fullWidth
          sx={{ mt: 1.5 }}
          disabled={accepting}
          onClick={onAccept}
        >
          {accepting ? <CircularProgress size={22} color="inherit" /> : `Accept · earn ${money(job.youEarn)}`}
        </Button>
      </CardContent>
    </Card>
  )
}

function Job({ job, token, onChange, onDelivered }: {
  job: GoOrder
  token: string
  onChange: () => void
  onDelivered: (jobId: number) => void
}) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function act(kind: 'pickup' | 'deliver') {
    setError('')
    setBusy(true)
    try {
      await api.raw(
        'POST',
        `/go/driver/jobs/${job.id}/${kind}`,
        kind === 'deliver' ? { code } : {},
        token,
      )
      if (kind === 'deliver') onDelivered(job.id)
      playSound(kind === 'deliver' ? 'delivered' : 'pickup')
      onChange()
    } catch (e) {
      playSound('error')
      setError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  const target = job.status === 'ASSIGNED'
    ? { lat: job.pickupLat, lng: job.pickupLng }
    : { lat: job.dropLat, lng: job.dropLng }

  return (
    <Card variant="outlined" sx={{ mb: 2 }}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6">Go job #{job.id} · {goVehicleLabels[job.vehicleType] ?? job.vehicleType}</Typography>
          <Chip color="primary" label={goStatusLabels[job.status]} />
        </Stack>
        {error && <Alert severity="error" sx={{ my: 1 }}>{error}</Alert>}
        <Typography variant="body2" sx={{ mt: 1 }}>Pickup: {job.pickupAddress}</Typography>
        <Typography variant="body2">Drop: {job.dropAddress}</Typography>
        <Typography variant="body2">Receiver: {job.receiverName} · {job.receiverPhone}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Customer {job.customerPhone} · {job.distanceKm} km · collect {money(job.fare)} cash{job.itemDescription ? ` · ${job.itemDescription}` : ''}</Typography>
        <GoMap pickup={{ lat: job.pickupLat, lng: job.pickupLng }} drop={{ lat: job.dropLat, lng: job.dropLng }} height={220} />
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap' }}>
          <Button variant="outlined" href={`https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lng}`} target="_blank" rel="noreferrer">Navigate</Button>
          {job.status === 'ASSIGNED' && (
            <Button variant="contained" disabled={busy} onClick={() => void act('pickup')}>
              {busy ? <CircularProgress size={20} color="inherit" /> : 'Picked up'}
            </Button>
          )}
        </Stack>
        {job.status === 'PICKED_UP' && (
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            <TextField size="small" label="Receiver's 6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            <Button variant="contained" disabled={busy || code.length !== 6} onClick={() => void act('deliver')}>
              {busy ? <CircularProgress size={20} color="inherit" /> : 'Complete delivery'}
            </Button>
          </Stack>
        )}
      </CardContent>
    </Card>
  )
}

export default function GoDriverPage({ user }: { user: AuthUser }) {
  const token = user.accessToken
  const driver = useGoDriver()
  const [sharing, setSharing] = useState(() => (typeof navigator !== 'undefined' && navigator.geolocation ? '' : 'This device cannot share location.'))
  const [, setSoundTick] = useState(0)
  const jobsRef = useRef<GoOrder[]>([])

  const jobs = useMemo(() => driver?.jobs ?? [], [driver?.jobs])
  useEffect(() => {
    jobsRef.current = jobs
  }, [jobs])

  // Share live location for every active job while this page is open.
  useEffect(() => {
    if (!navigator.geolocation) return
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        setSharing('Sharing your live location with customers.')
        for (const job of jobsRef.current) {
          api.raw('POST', `/go/driver/jobs/${job.id}/location`, { latitude: position.coords.latitude, longitude: position.coords.longitude }, token).catch(() => undefined)
        }
      },
      () => setSharing('Allow location access so customers can see you on the map.'),
      { enableHighAccuracy: true, maximumAge: 5000 },
    )
    return () => navigator.geolocation.clearWatch(watch)
  }, [token])

  useEffect(() => {
    const timer = window.setInterval(() => setSoundTick((tick) => tick + 1), 2_000)
    return () => window.clearInterval(timer)
  }, [])
  const soundBlocked = !isSoundMuted() && !audioReady()

  if (!driver) {
    // The provider is mounted in the staff shell for drivers; this only shows
    // if the page is ever rendered outside it.
    return <Alert severity="error">Go jobs are unavailable right now. Please reload the app.</Alert>
  }

  const busyWithJob = jobs.length > 0

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 800 }}>Go jobs</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        Go online to see open requests near you. New requests pop up with a sound on any page — keep the app open.
      </Typography>

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <Box>
              <Typography sx={{ fontWeight: 700 }}>{driver.online ? 'You are online' : 'You are offline'}</Typography>
              <Typography variant="body2" color="text.secondary">
                {driver.online
                  ? busyWithJob
                    ? 'Finish your current job — new requests pause while you are busy.'
                    : 'Waiting for requests. We will ring and pop up when one arrives.'
                  : 'Go online to start receiving Go requests.'}
              </Typography>
            </Box>
            <FormControlLabel
              control={(
                <Switch
                  checked={driver.online}
                  disabled={driver.onlineBusy}
                  onChange={(event) => void driver.setOnline(event.target.checked)}
                  slotProps={{ input: { 'aria-label': 'Go online for Go requests' } }}
                />
              )}
              label={driver.onlineBusy ? 'Updating…' : driver.online ? 'Online' : 'Go online'}
            />
          </Stack>
          {driver.onlineError && <Alert severity="warning" sx={{ mt: 1.5 }}>{driver.onlineError}</Alert>}
          {soundBlocked && (
            <Alert
              severity="warning"
              sx={{ mt: 1.5 }}
              action={(
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => void unlockAudio().then((ok) => {
                    setSoundTick((tick) => tick + 1)
                    if (ok) playSound('success')
                  })}
                >
                  Enable sound
                </Button>
              )}
            >
              Request sounds are blocked until you interact with the app. Enable sound so you hear new requests.
            </Alert>
          )}
        </CardContent>
      </Card>

      {sharing && <Alert severity="info" sx={{ mb: 2 }}>{sharing}</Alert>}

      <Typography variant="h6" sx={{ mb: 1 }}>
        Open requests{driver.online && driver.available.length > 0 ? ` (${driver.available.length})` : ''}
      </Typography>
      {!driver.online && (
        <Typography color="text.secondary" sx={{ mb: 2 }}>You are offline, so open requests are hidden. Go online to see them.</Typography>
      )}
      {driver.online && driver.available.length === 0 && (
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          {busyWithJob ? 'No new requests while you are on a job.' : 'No open requests right now. New ones will pop up here with a sound.'}
        </Typography>
      )}
      {driver.available.map((job) => (
        <RequestCard
          key={job.id}
          job={job}
          accepting={driver.acceptingId === job.id}
          onAccept={() => void driver.accept(job)}
        />
      ))}

      <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>Your jobs</Typography>
      {driver.jobsLoaded && jobs.length === 0 && (
        <Typography color="text.secondary">No Go jobs assigned to you right now.</Typography>
      )}
      {jobs.map((job) => (
        <Job
          key={job.id}
          job={job}
          token={token}
          onChange={() => void driver.refresh()}
          onDelivered={driver.markExpectedRemoval}
        />
      ))}
    </Box>
  )
}
