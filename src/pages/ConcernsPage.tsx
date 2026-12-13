import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, Grid, MenuItem, Stack, TextField, Typography,
} from '@mui/material'
import { api, ApiError } from '../api'
import type { AuthUser, Concern, ConcernAttachment, ConcernStatus } from '../types'
import { EmptyState, LoadingState, PageHeader } from '../components/common'
import ConcernTimeline from '../components/ConcernTimeline'
import ConcernAttachments from '../components/ConcernAttachments'
import { formatDateTime } from '../utils'

type Props = { user: AuthUser }
type StatusFilter = ConcernStatus | 'ALL'

const concernStatuses: ConcernStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']

function isFinalConcernStatus(status: ConcernStatus): boolean {
  return status === 'RESOLVED' || status === 'CLOSED'
}

export default function ConcernsPage({ user }: Props) {
  const [concerns, setConcerns] = useState<Concern[]>([])
  const [filter, setFilter] = useState<StatusFilter>('ALL')
  const [active, setActive] = useState<Concern | null>(null)
  const [nextStatus, setNextStatus] = useState<ConcernStatus>('IN_PROGRESS')
  const [response, setResponse] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadConcerns = useCallback(async () => {
    try {
      setConcerns(await api.companyConcerns(user.accessToken, filter === 'ALL' ? undefined : filter))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load customer concerns.')
    } finally {
      setLoading(false)
    }
  }, [filter, user.accessToken])

  useEffect(() => {
    void Promise.resolve().then(loadConcerns)
  }, [loadConcerns])

  function openConcern(concern: Concern) {
    setActive(concern)
    setNextStatus(concern.status)
    setResponse(concern.companyResponse ?? '')
    setError('')
  }

  function attachmentAdded(concernId: number, attachment: ConcernAttachment) {
    const add = (item: Concern) => item.id === concernId ? { ...item, attachments: [...item.attachments, attachment] } : item
    setConcerns((current) => current.map(add))
    setActive((current) => current && add(current))
  }

  async function saveResponse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!active || isFinalConcernStatus(active.status)) return
    setSaving(true)
    setError('')
    try {
      const updated = await api.updateConcern(active.id, {
        status: nextStatus,
        companyResponse: response,
      }, user.accessToken)
      setConcerns((current) => current.map((item) => item.id === updated.id ? updated : item))
      setActive(null)
      setNotice(`Concern for ${updated.shipmentNumber} updated.`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to update this concern.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Box>
      <PageHeader
        eyebrow="CUSTOMER SUPPORT"
        title="Shipment concerns"
        description="Review customer issues and record a clear response."
      />
      {notice && <Alert severity="success" sx={{ mb: 2.5 }} onClose={() => setNotice('')}>{notice}</Alert>}
      {error && !active && <Alert severity="error" sx={{ mb: 2.5 }} action={<Button color="inherit" size="small" onClick={() => { setError(''); setLoading(true); void loadConcerns() }}>Try again</Button>}>{error}</Alert>}
      <Card className="content-card">
        <Box className="list-toolbar">
          <Typography variant="body2" color="text.secondary">{concerns.length} concerns</Typography>
          <TextField
            select
            size="small"
            label="Status"
            value={filter}
            onChange={(event) => { setLoading(true); setError(''); setFilter(event.target.value as StatusFilter) }}
            sx={{ width: 190 }}
          >
            <MenuItem value="ALL">All statuses</MenuItem>
            {concernStatuses.map((status) => <MenuItem key={status} value={status}>{status.replaceAll('_', ' ')}</MenuItem>)}
          </TextField>
        </Box>
        {loading ? <LoadingState label="Loading concerns…" /> : concerns.length === 0 ? (
          <EmptyState title="No concerns in this view" description="Customer-submitted shipment concerns will appear here." />
        ) : (
          <Grid container spacing={1.5} sx={{ p: 2 }}>
            {concerns.map((concern) => (
              <Grid key={concern.id} size={{ xs: 12, md: 6 }}>
                <Card className="concern-card" component="button" type="button" onClick={() => openConcern(concern)}>
                  <CardContent>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}>
                      <Box><Typography variant="body2" sx={{ fontWeight: 750 }}>{concern.shipmentNumber}</Typography><Typography variant="caption" color="text.secondary">{concern.category.replaceAll('_', ' ')} · {formatDateTime(concern.createdAt)}</Typography></Box>
                      <ConcernChip status={concern.status} />
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 1.5 }} className="concern-description">{concern.description}</Typography>
                    {concern.companyResponse && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Response recorded</Typography>}
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </Card>
      <Dialog open={Boolean(active)} onClose={() => !saving && setActive(null)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={(event) => void saveResponse(event)}>
          <DialogTitle>{active && isFinalConcernStatus(active.status) ? 'Concern details' : 'Respond to concern'}</DialogTitle>
          <DialogContent>
            {active && <Stack spacing={2} sx={{ pt: 0.5 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}><Typography sx={{ fontWeight: 700 }}>{active.shipmentNumber} · {active.category.replaceAll('_', ' ')}</Typography><ConcernChip status={active.status} /></Stack>
              <Box><Typography className="eyebrow">CUSTOMER MESSAGE</Typography><Typography sx={{ mt: 0.5 }}>{active.description}</Typography></Box>
              <Divider />
              <ConcernTimeline concern={active} audience="company" />
              <Divider />
              <ConcernAttachments key={active.id} concern={active} audience="company" token={user.accessToken} onAdded={(attachment) => attachmentAdded(active.id, attachment)} />
              <Divider />
              {active && isFinalConcernStatus(active.status) && (
                <Alert severity="success">This concern is {active.status.toLowerCase()} and is read-only.</Alert>
              )}
              <TextField required select fullWidth label="Status" disabled={Boolean(active && isFinalConcernStatus(active.status))} value={nextStatus} onChange={(event) => setNextStatus(event.target.value as ConcernStatus)}>
                {concernStatuses.map((status) => <MenuItem key={status} value={status}>{status.replaceAll('_', ' ')}</MenuItem>)}
              </TextField>
              <TextField fullWidth multiline minRows={3} label="Company response" disabled={Boolean(active && isFinalConcernStatus(active.status))} slotProps={{ htmlInput: { maxLength: 4000 } }} value={response} onChange={(event) => setResponse(event.target.value)} />
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setActive(null)}>{active && isFinalConcernStatus(active.status) ? 'Close' : 'Cancel'}</Button>
            {active && !isFinalConcernStatus(active.status) && <Button type="submit" variant="contained" disabled={saving}>{saving ? 'Saving…' : 'Save response'}</Button>}
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  )
}

function ConcernChip({ status }: { status: ConcernStatus }) {
  const color = status === 'RESOLVED' || status === 'CLOSED' ? 'success' : status === 'IN_PROGRESS' ? 'info' : 'warning'
  return <Chip size="small" color={color} label={status.replaceAll('_', ' ')} />
}
