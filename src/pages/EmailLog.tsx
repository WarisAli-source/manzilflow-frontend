import { useState } from 'react'
import { Button, Card, CardContent, Chip, Stack, Typography } from '@mui/material'
import { api } from '../api'
import { formatDateTime } from '../utils'
import { DataTable, ErrorState, useAsync, type Column } from '../ui'

type Row = { id: number; eventType: string; to: string; subject: string; status: string; attempts: number; lastError?: string; createdAt: string; sentAt?: string }

export default function EmailLog({ token }: { token: string }) {
  const { data, loading, error: loadError, reload } = useAsync(() => api.raw<Row[]>('GET', '/platform/email-outbox', undefined, token), [token])
  const [error, setError] = useState('')

  async function retry(id: number) {
    setError('')
    try { await api.raw('POST', `/platform/email-outbox/${id}/retry`, {}, token); reload() } catch (e) { setError(e instanceof Error ? e.message : 'Could not retry') }
  }

  const columns: Column<Row>[] = [
    { key: 'when', header: 'When', sortValue: (r) => r.createdAt, render: (r) => formatDateTime(r.createdAt) },
    { key: 'to', header: 'To', sortValue: (r) => r.to, render: (r) => r.to },
    { key: 'subject', header: 'Subject', render: (r) => r.subject },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => (<><Chip size="small" color={r.status === 'SENT' ? 'success' : r.status === 'PENDING' ? 'warning' : 'error'} label={`${r.status.toLowerCase()} · ${r.attempts} tries`} />{r.lastError ? ` ${r.lastError}` : ''}</>) },
    { key: 'action', header: '', render: (r) => r.status !== 'SENT' ? <Button size="small" onClick={() => void retry(r.id)}>Retry</Button> : null },
  ]

  return <Stack spacing={2}>
    <Typography variant="h5" sx={{ fontWeight: 800 }}>Email log</Typography>
    <Typography color="text.secondary">Emails that failed on the first try. They are retried automatically (sign-in codes for 9 minutes). Emails that sent first time are not listed; see Brevo's own log for those.</Typography>
    {(error || loadError) && <ErrorState message={error || loadError} onRetry={reload} />}
    <Card><CardContent>
      <DataTable columns={columns} rows={data ?? []} rowKey={(r) => r.id} loading={loading} emptyTitle="No failed emails 🎉" dense />
    </CardContent></Card>
  </Stack>
}
