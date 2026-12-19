import { useState } from 'react'
import { Button, Card, CardContent, Chip, Stack, Typography } from '@mui/material'
import { api } from '../api'
import { formatDateTime } from '../utils'
import { ErrorState, useAsync } from '../ui'
import { GridTable, type GridColumn } from '../components/grid'

type Row = { id: number; eventType: string; to: string; subject: string; status: string; attempts: number; lastError?: string; createdAt: string; sentAt?: string }

export default function EmailLog({ token }: { token: string }) {
  const { data, loading, error: loadError, reload } = useAsync(() => api.raw<Row[]>('GET', '/platform/email-outbox', undefined, token), [token])
  const [error, setError] = useState('')

  async function retry(id: number) {
    setError('')
    try { await api.raw('POST', `/platform/email-outbox/${id}/retry`, {}, token); reload() } catch (e) { setError(e instanceof Error ? e.message : 'Could not retry') }
  }

  const columns: GridColumn<Row>[] = [
    { id: 'when', name: 'When', value: (r) => r.createdAt, render: (r) => formatDateTime(r.createdAt) },
    { id: 'to', name: 'To', value: (r) => r.to, render: (r) => r.to },
    { id: 'subject', name: 'Subject', value: (r) => r.subject, render: (r) => r.subject },
    { id: 'status', name: 'Status', value: (r) => r.status, render: (r) => (<><Chip size="small" color={r.status === 'SENT' ? 'success' : r.status === 'PENDING' ? 'warning' : 'error'} label={`${r.status.toLowerCase()} · ${r.attempts} tries`} />{r.lastError ? ` ${r.lastError}` : ''}</>) },
    { id: 'action', name: '', sortable: false, value: () => '', render: (r) => r.status !== 'SENT' ? <Button size="small" onClick={() => void retry(r.id)}>Retry</Button> : null },
  ]

  return <Stack spacing={2}>
    <Typography variant="h5" sx={{ fontWeight: 800 }}>Email log</Typography>
    <Typography color="text.secondary">Emails that failed on the first try. They are retried automatically (sign-in codes for 9 minutes). Emails that sent first time are not listed; see Brevo's own log for those.</Typography>
    {(error || loadError) && <ErrorState message={error || loadError} onRetry={reload} />}
    <Card><CardContent>
      <GridTable columns={columns} rows={data ?? []} emptyText={loading ? 'Loading…' : 'No failed emails 🎉'} />
    </CardContent></Card>
  </Stack>
}
