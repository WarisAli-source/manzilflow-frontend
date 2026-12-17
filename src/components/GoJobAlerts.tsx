import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Snackbar, Stack, Typography, useMediaQuery, useTheme,
} from '@mui/material'
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded'
import PlaceRoundedIcon from '@mui/icons-material/PlaceRounded'
import { api, ApiError } from '../api'
import { goVehicleLabels, money, type AvailableJob, type GoOrder } from '../go'
import { GoDriverContext, type GoDriverState } from '../goDriverContext'
import { audioReady, isSoundMuted, playSound, setSoundMuted, unlockAudio } from '../sound'

/**
 * Driver alert hub, mounted once in the staff shell for DRIVER users so a new
 * Go request pops up (with sound + vibration) on any page, not just Go jobs.
 *
 * It is the single poller for /go/driver/available (5s while online) and
 * /go/driver/jobs (8s), and shares that state with GoDriverPage through
 * GoDriverContext — the page itself does not poll, so there is no double
 * polling or competing diffing.
 *
 * Diffing rules:
 * - The first successful load after mount is a silent baseline (requests/jobs
 *   already there don't alert). Explicitly toggling online is different: jobs
 *   already waiting in the bucket do alert, that's why the driver went online.
 * - A dismissed request stays in the bucket list but won't pop up again while
 *   it remains available; if it disappears and later reappears it alerts again.
 * - A job vanishing from /go/driver/jobs means cancelled or reassigned away,
 *   unless the driver just completed it (markExpectedRemoval) — that alerts.
 * - Accepting a request suppresses the "new assigned job" alert for it.
 */

const ONLINE_KEY = 'manzilflow.goOnline'
const AVAILABLE_POLL_MS = 5_000
const JOBS_POLL_MS = 8_000
const HEARTBEAT_MS = 60_000
const ALERT_REPEAT_MS = 2_600
const ALERT_SOUND_CAP_MS = 60_000
const MAX_QUEUED_REQUEST_ALERTS = 3

type DriverAlert =
  | { kind: 'request'; job: AvailableJob }
  | { kind: 'assigned'; job: GoOrder }
  | { kind: 'removed'; job: GoOrder }

type Coords = { latitude: number; longitude: number }

function currentPosition(): Promise<Coords | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 4_000, maximumAge: 30_000 },
    )
  })
}

function readPersistedOnline(): boolean {
  try {
    return localStorage.getItem(ONLINE_KEY) === '1'
  } catch {
    return false
  }
}

export default function GoJobAlertsProvider({
  token,
  onOpenJobs,
  children,
}: {
  token: string
  onOpenJobs?: () => void
  children: ReactNode
}) {
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))

  const [online, setOnlineState] = useState(() => readPersistedOnline())
  const [onlineBusy, setOnlineBusy] = useState(false)
  const [onlineError, setOnlineError] = useState('')
  const [available, setAvailable] = useState<AvailableJob[]>([])
  const [jobs, setJobs] = useState<GoOrder[]>([])
  const [jobsLoaded, setJobsLoaded] = useState(false)
  const [acceptingId, setAcceptingId] = useState<number | null>(null)
  const [queue, setQueueState] = useState<DriverAlert[]>([])
  const [snackbar, setSnackbar] = useState('')
  const [, setSoundTick] = useState(0)

  const onlineRef = useRef(online)
  const queueRef = useRef<DriverAlert[]>([])
  const knownAvailableIds = useRef<Set<number>>(new Set())
  const availableBaselineDone = useRef(false)
  const dismissedIds = useRef<Set<number>>(new Set())
  const knownJobs = useRef<Map<number, GoOrder>>(new Map())
  const jobsBaselineDone = useRef(false)
  // Time-boxed suppressions (id -> expiry): a stale in-flight poll must not
  // consume them before the load that actually reflects the change arrives.
  const expectedRemovalIds = useRef<Map<number, number>>(new Map())
  const justAcceptedIds = useRef<Map<number, number>>(new Map())

  const updateQueue = useCallback((update: (current: DriverAlert[]) => DriverAlert[]) => {
    queueRef.current = update(queueRef.current)
    setQueueState(queueRef.current)
  }, [])

  const enqueue = useCallback((alerts: DriverAlert[]) => {
    if (alerts.length === 0) return
    updateQueue((current) => {
      const next = [...current]
      for (const alert of alerts) {
        if (next.some((queued) => queued.kind === alert.kind && queued.job.id === alert.job.id)) continue
        if (alert.kind === 'request' && next.filter((queued) => queued.kind === 'request').length >= MAX_QUEUED_REQUEST_ALERTS) continue
        next.push(alert)
      }
      return next
    })
  }, [updateQueue])

  const loadJobs = useCallback(async () => {
    let list: GoOrder[]
    try {
      list = await api.raw<GoOrder[]>('GET', '/go/driver/jobs', undefined, token)
    } catch {
      return // Keep the last list; a failed poll must not look like removals.
    }
    const now = Date.now()
    for (const map of [expectedRemovalIds.current, justAcceptedIds.current]) {
      for (const [id, expiry] of map) if (expiry < now) map.delete(id)
    }
    if (jobsBaselineDone.current) {
      const nextIds = new Set(list.map((job) => job.id))
      const assigned = list.filter((job) => !knownJobs.current.has(job.id) && !justAcceptedIds.current.has(job.id))
      const removed = [...knownJobs.current.values()].filter(
        (job) => !nextIds.has(job.id) && !expectedRemovalIds.current.has(job.id),
      )
      enqueue([
        ...assigned.map((job): DriverAlert => ({ kind: 'assigned', job })),
        ...removed.map((job): DriverAlert => ({ kind: 'removed', job })),
      ])
    }
    knownJobs.current = new Map(list.map((job) => [job.id, job]))
    jobsBaselineDone.current = true
    setJobs(list)
    setJobsLoaded(true)
  }, [token, enqueue])

  const loadAvailable = useCallback(async () => {
    if (!onlineRef.current) return
    let list: AvailableJob[]
    try {
      list = await api.raw<AvailableJob[]>('GET', '/go/driver/available', undefined, token)
    } catch {
      return
    }
    const ids = new Set(list.map((job) => job.id))
    // A request that vanished while its popup was up was taken or cancelled.
    const current = queueRef.current[0]
    if (current?.kind === 'request' && !ids.has(current.job.id)) {
      setSnackbar(`Request #${current.job.id} is no longer available — another driver may have taken it.`)
    }
    updateQueue((queued) => queued.filter((alert) => alert.kind !== 'request' || ids.has(alert.job.id)))
    if (availableBaselineDone.current) {
      const fresh = list
        .filter((job) => !knownAvailableIds.current.has(job.id) && !dismissedIds.current.has(job.id))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      enqueue(fresh.map((job): DriverAlert => ({ kind: 'request', job })))
    }
    dismissedIds.current = new Set([...dismissedIds.current].filter((id) => ids.has(id)))
    knownAvailableIds.current = ids
    availableBaselineDone.current = true
    setAvailable(list)
  }, [token, enqueue, updateQueue])

  const refresh = useCallback(async () => {
    await Promise.all([loadJobs(), loadAvailable()])
  }, [loadJobs, loadAvailable])

  const postOnline = useCallback(async (next: boolean, coords: Coords | null) => {
    await api.raw('POST', '/go/driver/online', {
      online: next,
      ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
    }, token)
  }, [token])

  const setOnline = useCallback(async (next: boolean) => {
    if (onlineBusy || next === onlineRef.current) return
    setOnlineBusy(true)
    setOnlineError('')
    void unlockAudio() // The toggle click is the gesture that unlocks sound.
    try {
      const coords = next ? await currentPosition() : null
      await postOnline(next, coords)
      onlineRef.current = next
      setOnlineState(next)
      try {
        localStorage.setItem(ONLINE_KEY, next ? '1' : '0')
      } catch {
        // Online state just won't be restored after a reload.
      }
      if (next) {
        if (!coords) {
          setOnlineError('You are online without a location. Allow location access so pickup distances are accurate.')
        }
        playSound('statusChange')
        // Going online on purpose: requests already waiting should alert,
        // unlike the silent baseline on first app load.
        knownAvailableIds.current = new Set()
        availableBaselineDone.current = true
        await loadAvailable()
      } else {
        setAvailable([])
        knownAvailableIds.current = new Set()
        dismissedIds.current = new Set()
        updateQueue((queued) => queued.filter((alert) => alert.kind !== 'request'))
      }
    } catch (caught) {
      playSound('error')
      const message = caught instanceof Error ? caught.message : 'Could not change your online status.'
      setOnlineError(message)
      setSnackbar(message)
    } finally {
      setOnlineBusy(false)
    }
  }, [onlineBusy, postOnline, loadAvailable, updateQueue])

  const accept = useCallback(async (job: AvailableJob): Promise<boolean> => {
    if (acceptingId !== null) return false
    setAcceptingId(job.id)
    void unlockAudio()
    try {
      await api.raw('POST', `/go/driver/jobs/${job.id}/accept`, {}, token)
      justAcceptedIds.current.set(job.id, Date.now() + 30_000)
      updateQueue((queued) => queued.filter((alert) => !(alert.kind === 'request' && alert.job.id === job.id)))
      setAvailable((list) => list.filter((item) => item.id !== job.id))
      playSound('success')
      setSnackbar(`Job #${job.id} accepted — head to the pickup.`)
      await refresh()
      onOpenJobs?.()
      return true
    } catch (caught) {
      playSound('error')
      if (caught instanceof ApiError && caught.status === 409) {
        updateQueue((queued) => queued.filter((alert) => !(alert.kind === 'request' && alert.job.id === job.id)))
        setAvailable((list) => list.filter((item) => item.id !== job.id))
        setSnackbar(`Another driver took request #${job.id}.`)
        await loadAvailable()
      } else {
        setSnackbar(caught instanceof Error ? caught.message : 'Could not accept this request.')
      }
      return false
    } finally {
      setAcceptingId(null)
    }
  }, [acceptingId, token, refresh, loadAvailable, onOpenJobs, updateQueue])

  const markExpectedRemoval = useCallback((jobId: number) => {
    expectedRemovalIds.current.set(jobId, Date.now() + 30_000)
  }, [])

  // Polling. Background tabs throttle timers, so also refresh when the tab
  // becomes visible again — a driver returning to the app sees fresh state.
  useEffect(() => {
    const first = window.setTimeout(() => void refresh(), 0)
    const availableTimer = window.setInterval(() => void loadAvailable(), AVAILABLE_POLL_MS)
    const jobsTimer = window.setInterval(() => void loadJobs(), JOBS_POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(availableTimer)
      window.clearInterval(jobsTimer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh, loadAvailable, loadJobs])

  // If the driver was online last session, reaffirm presence (with location)
  // so the backend bucket matches what the toggle shows. Baseline stays silent.
  useEffect(() => {
    if (!readPersistedOnline()) return
    let cancelled = false
    void (async () => {
      try {
        await postOnline(true, await currentPosition())
        if (!cancelled) void loadAvailable()
      } catch {
        if (cancelled) return
        onlineRef.current = false
        setOnlineState(false)
        setOnlineError('You were marked offline — tap Go online to start receiving requests again.')
      }
    })()
    return () => {
      cancelled = true
    }
    // Mount only: reaffirming on every render would spam the endpoint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Presence heartbeat with fresh location while online.
  useEffect(() => {
    if (!online) return
    const timer = window.setInterval(() => {
      void currentPosition().then((coords) => postOnline(true, coords)).catch(() => undefined)
    }, HEARTBEAT_MS)
    return () => window.clearInterval(timer)
  }, [online, postOnline])

  const current = queue[0] ?? null

  // Repeating attention sound + vibration while a request/assignment popup is
  // up, capped so a forgotten phone doesn't buzz forever. The dialog itself
  // stays until accepted, dismissed, or the request disappears.
  useEffect(() => {
    if (!current) return
    if (current.kind === 'removed') {
      playSound('cancelled')
      return
    }
    const kind = current.kind === 'request' ? 'newRequest' : 'assigned'
    playSound(kind)
    const repeat = window.setInterval(() => playSound(kind), ALERT_REPEAT_MS)
    const cap = window.setTimeout(() => window.clearInterval(repeat), ALERT_SOUND_CAP_MS)
    return () => {
      window.clearInterval(repeat)
      window.clearTimeout(cap)
    }
  }, [current])

  // Surface an "Enable sound" affordance when autoplay rules kept the
  // AudioContext suspended (no interaction yet this session).
  useEffect(() => {
    if (!current) return
    const timer = window.setInterval(() => setSoundTick((tick) => tick + 1), 1_000)
    return () => window.clearInterval(timer)
  }, [current])
  const soundBlocked = Boolean(current) && !isSoundMuted() && !audioReady()

  const dismissCurrent = useCallback(() => {
    const alert = queueRef.current[0]
    if (alert?.kind === 'request') dismissedIds.current.add(alert.job.id)
    updateQueue((queued) => queued.slice(1))
  }, [updateQueue])

  async function enableSound() {
    setSoundMuted(false)
    if (await unlockAudio()) {
      setSoundTick((tick) => tick + 1)
      playSound(current?.kind === 'assigned' ? 'assigned' : 'newRequest')
    }
  }

  const value = useMemo<GoDriverState>(() => ({
    online,
    onlineBusy,
    onlineError,
    setOnline,
    available,
    jobs,
    jobsLoaded,
    acceptingId,
    accept,
    refresh,
    markExpectedRemoval,
  }), [online, onlineBusy, onlineError, setOnline, available, jobs, jobsLoaded, acceptingId, accept, refresh, markExpectedRemoval])

  const moreWaiting = current?.kind === 'request'
    ? Math.max(queue.filter((alert) => alert.kind === 'request').length - 1, available.length - 1)
    : 0

  return (
    <GoDriverContext.Provider value={value}>
      {children}
      <Dialog
        open={Boolean(current)}
        onClose={dismissCurrent}
        fullScreen={fullScreen}
        maxWidth="sm"
        fullWidth
        aria-labelledby="go-alert-title"
      >
        {current?.kind === 'request' && (
          <>
            <DialogTitle id="go-alert-title" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <NotificationsActiveRoundedIcon color="primary" /> New Go request #{current.job.id}
            </DialogTitle>
            <DialogContent>
              <Stack spacing={1.5}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="h4" sx={{ fontWeight: 800 }}>{money(current.job.youEarn)}</Typography>
                  <Typography color="text.secondary">you earn · fare {money(current.job.fare)} · pay {current.job.paymentMode.toLowerCase()}</Typography>
                  <Chip label={goVehicleLabels[current.job.vehicleType] ?? current.job.vehicleType} />
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {current.job.pickupDistanceKm != null ? `Pickup ${current.job.pickupDistanceKm} km away · ` : ''}
                  Trip {current.job.distanceKm} km
                  {current.job.itemDescription ? ` · ${current.job.itemDescription}` : ''}
                </Typography>
                <Box>
                  <Typography variant="body2"><PlaceRoundedIcon fontSize="small" color="success" sx={{ verticalAlign: 'middle', mr: 0.5 }} />Pickup: {current.job.pickupAddress}</Typography>
                  <Typography variant="body2"><PlaceRoundedIcon fontSize="small" color="error" sx={{ verticalAlign: 'middle', mr: 0.5 }} />Drop: {current.job.dropAddress}</Typography>
                </Box>
                {moreWaiting > 0 && (
                  <Typography variant="body2" color="text.secondary">+{moreWaiting} more request{moreWaiting === 1 ? '' : 's'} waiting in your bucket.</Typography>
                )}
                {soundBlocked && (
                  <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void enableSound()}>Enable sound</Button>}>
                    Sound is blocked until you interact with the app. Tap Enable sound so the next request rings.
                  </Alert>
                )}
                {isSoundMuted() && (
                  <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => void enableSound()}>Unmute</Button>}>
                    Notification sounds are muted.
                  </Alert>
                )}
              </Stack>
            </DialogContent>
            <DialogActions sx={{ p: 2, gap: 1 }}>
              <Button variant="outlined" size="large" onClick={dismissCurrent} disabled={acceptingId !== null}>Dismiss</Button>
              <Button
                variant="contained"
                size="large"
                sx={{ flex: 1 }}
                disabled={acceptingId !== null}
                onClick={() => void accept(current.job)}
              >
                {acceptingId === current.job.id ? <CircularProgress size={22} color="inherit" /> : `Accept · earn ${money(current.job.youEarn)}`}
              </Button>
            </DialogActions>
          </>
        )}
        {current?.kind === 'assigned' && (
          <>
            <DialogTitle id="go-alert-title" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <NotificationsActiveRoundedIcon color="primary" /> New job assigned to you
            </DialogTitle>
            <DialogContent>
              <Stack spacing={1.5}>
                <Typography variant="body2" color="text.secondary">
                  Job #{current.job.id} · {goVehicleLabels[current.job.vehicleType] ?? current.job.vehicleType} · {money(current.job.fare)} · {current.job.distanceKm} km
                </Typography>
                <Box>
                  <Typography variant="body2"><PlaceRoundedIcon fontSize="small" color="success" sx={{ verticalAlign: 'middle', mr: 0.5 }} />Pickup: {current.job.pickupAddress}</Typography>
                  <Typography variant="body2"><PlaceRoundedIcon fontSize="small" color="error" sx={{ verticalAlign: 'middle', mr: 0.5 }} />Drop: {current.job.dropAddress}</Typography>
                </Box>
                {soundBlocked && (
                  <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void enableSound()}>Enable sound</Button>}>
                    Sound is blocked until you interact with the app.
                  </Alert>
                )}
              </Stack>
            </DialogContent>
            <DialogActions sx={{ p: 2, gap: 1 }}>
              <Button variant="outlined" size="large" onClick={dismissCurrent}>Dismiss</Button>
              <Button
                variant="contained"
                size="large"
                sx={{ flex: 1 }}
                onClick={() => {
                  dismissCurrent()
                  onOpenJobs?.()
                }}
              >
                View job
              </Button>
            </DialogActions>
          </>
        )}
        {current?.kind === 'removed' && (
          <>
            <DialogTitle id="go-alert-title">Job #{current.job.id} is no longer yours</DialogTitle>
            <DialogContent>
              <Typography variant="body2" color="text.secondary">
                This job was cancelled or reassigned to another driver, so it has been removed from your list.
                {current.job.status === 'PICKED_UP' ? ' If you already collected the parcel, contact dispatch before handing it over.' : ''}
              </Typography>
              <Typography variant="body2" sx={{ mt: 1 }}>{current.job.pickupAddress} → {current.job.dropAddress}</Typography>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
              <Button variant="contained" size="large" sx={{ flex: 1 }} onClick={dismissCurrent}>Got it</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
      <Snackbar
        open={Boolean(snackbar)}
        autoHideDuration={6000}
        onClose={() => setSnackbar('')}
        message={snackbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </GoDriverContext.Provider>
  )
}
