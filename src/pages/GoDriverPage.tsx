import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Chip, Stack, TextField, Typography } from '@mui/material'
import { api } from '../api'
import type { AuthUser } from '../types'
import GoMap from '../components/GoMap'
import { goStatusLabels, goVehicleLabels, money, type GoOrder } from '../go'

function Job({ job, token, onChange }: { job: GoOrder; token: string; onChange: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  async function act(path: string, body?: unknown) {
    setError('')
    try { await api.raw('POST', path, body ?? {}, token); onChange() } catch (e) { setError(e instanceof Error ? e.message : 'Action failed') }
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
          {job.status === 'ASSIGNED' && <Button variant="contained" onClick={() => void act(`/go/driver/jobs/${job.id}/pickup`)}>Picked up</Button>}
        </Stack>
        {job.status === 'PICKED_UP' && (
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            <TextField size="small" label="Receiver's 6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            <Button variant="contained" disabled={code.length !== 6} onClick={() => void act(`/go/driver/jobs/${job.id}/deliver`, { code })}>Complete delivery</Button>
          </Stack>
        )}
      </CardContent>
    </Card>
  )
}

export default function GoDriverPage({ user }: { user: AuthUser }) {
  const token = user.accessToken
  const [jobs, setJobs] = useState<GoOrder[]>([])
  const [loaded, setLoaded] = useState(false)
  const [sharing, setSharing] = useState(() => (typeof navigator !== 'undefined' && navigator.geolocation ? '' : 'This device cannot share location.'))
  const jobsRef = useRef<GoOrder[]>([])

  const load = useCallback(async () => {
    try {
      const list = await api.raw<GoOrder[]>('GET', '/go/driver/jobs', undefined, token)
      jobsRef.current = list
      setJobs(list)
    } catch { /* keep the last list */ }
    setLoaded(true)
  }, [token])

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => void load(), 8000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [load])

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

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 800, mb: 0.5 }}>Go jobs</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>On-demand orders assigned to you. Keep this page open so customers can follow you.</Typography>
      {sharing && <Alert severity="info" sx={{ mb: 2 }}>{sharing}</Alert>}
      {loaded && jobs.length === 0 && <Typography color="text.secondary">No Go jobs right now. New ones appear here once the dispatcher assigns them.</Typography>}
      {jobs.map((job) => <Job key={job.id} job={job} token={token} onChange={() => void load()} />)}
    </Box>
  )
}
