import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card, CardContent, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { api } from '../api'
import { formatDateTime } from '../utils'

type Row = { id: number; eventType: string; to: string; subject: string; status: string; attempts: number; lastError?: string; createdAt: string; sentAt?: string }

export default function EmailLog({ token }: { token: string }) {
  const [rows, setRows] = useState<Row[]>([])
  const [error, setError] = useState('')
  const load = useCallback(() => { api.raw<Row[]>('GET', '/platform/email-outbox', undefined, token).then(setRows).catch((e) => setError(e.message)) }, [token])
  useEffect(() => { const first = window.setTimeout(load, 0); return () => window.clearTimeout(first) }, [load])

  async function retry(id: number) {
    setError('')
    try { await api.raw('POST', `/platform/email-outbox/${id}/retry`, {}, token); load() } catch (e) { setError(e instanceof Error ? e.message : 'Could not retry') }
  }

  return <Stack spacing={2}>
    <Typography variant="h5" sx={{ fontWeight: 800 }}>Email log</Typography>
    <Typography color="text.secondary">Emails that failed on the first try. They are retried automatically (sign-in codes for 9 minutes). Emails that sent first time are not listed; see Brevo's own log for those.</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    <Card><CardContent>
      {rows.length === 0 ? <Typography color="text.secondary">No failed emails. 🎉</Typography> : (
        <Table size="small"><TableHead><TableRow><TableCell>When</TableCell><TableCell>To</TableCell><TableCell>Subject</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>{rows.map((row) => <TableRow key={row.id}>
            <TableCell>{formatDateTime(row.createdAt)}</TableCell><TableCell>{row.to}</TableCell><TableCell>{row.subject}</TableCell>
            <TableCell><Chip size="small" color={row.status === 'SENT' ? 'success' : row.status === 'PENDING' ? 'warning' : 'error'} label={`${row.status.toLowerCase()} · ${row.attempts} tries`} />{row.lastError ? ` ${row.lastError}` : ''}</TableCell>
            <TableCell>{row.status !== 'SENT' && <Button size="small" onClick={() => void retry(row.id)}>Retry</Button>}</TableCell>
          </TableRow>)}</TableBody></Table>
      )}
    </CardContent></Card>
  </Stack>
}
