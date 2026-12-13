import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { api, ApiError } from '../api'
import type { AuthUser, InboundItemCondition, InboundReceipt, InboundReceiptInput } from '../types'
import { EmptyState, LoadingState, PageHeader } from '../components/common'
import { formatDateTime } from '../utils'

const conditions: InboundItemCondition[] = ['GOOD', 'DAMAGED', 'DEFECTIVE']
const emptyForm: InboundReceiptInput = {
  senderName: '', senderPhone: '', trackingNumber: '', description: '', itemCondition: 'GOOD', notes: '',
}

export default function InboundPage({ user }: { user: AuthUser }) {
  const [receipts, setReceipts] = useState<InboundReceipt[]>([])
  const [form, setForm] = useState<InboundReceiptInput>(emptyForm)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setReceipts(await api.inboundReceipts(user.accessToken))
      setError('')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load inbound receipts.')
    } finally {
      setLoading(false)
    }
  }, [user.accessToken])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const set = (field: keyof InboundReceiptInput, value: string) =>
    setForm((current) => ({ ...current, [field]: value }))

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const created = await api.createInboundReceipt(form, user.accessToken)
      setReceipts((current) => [created, ...current])
      setOpen(false)
      setForm(emptyForm)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to record this receipt.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Box>
      <PageHeader
        eyebrow="WAREHOUSE"
        title="Inbound receiving"
        description="Record goods that arrive from outside senders."
        action={<Button variant="contained" onClick={() => { setError(''); setOpen(true) }}>Record receipt</Button>}
      />
      {error && !open && <Alert severity="error" sx={{ mb: 2.5 }} action={<Button color="inherit" size="small" onClick={() => void load()}>Try again</Button>}>{error}</Alert>}
      <Card className="content-card">
        {loading ? <LoadingState label="Loading receipts…" /> : receipts.length === 0 ? (
          <EmptyState title="No inbound receipts" description="Goods you record at the warehouse will appear here." />
        ) : (
          <TableContainer>
            <Table>
              <TableHead><TableRow>
                <TableCell>Received</TableCell><TableCell>Sender</TableCell><TableCell>Tracking number</TableCell>
                <TableCell>Description</TableCell><TableCell>Condition</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {receipts.map((receipt) => (
                  <TableRow key={receipt.id}>
                    <TableCell>{formatDateTime(receipt.receivedAt)}</TableCell>
                    <TableCell>{receipt.senderName}{receipt.senderPhone && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{receipt.senderPhone}</Typography>}</TableCell>
                    <TableCell>{receipt.trackingNumber || '—'}</TableCell>
                    <TableCell>{receipt.description}{receipt.notes && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{receipt.notes}</Typography>}</TableCell>
                    <TableCell><Chip size="small" color={receipt.itemCondition === 'GOOD' ? 'success' : 'warning'} label={receipt.itemCondition} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={(event) => void save(event)}>
          <DialogTitle>Record inbound receipt</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField required label="Sender name" value={form.senderName} slotProps={{ htmlInput: { maxLength: 255 } }} onChange={(event) => set('senderName', event.target.value)} />
              <TextField label="Sender phone" value={form.senderPhone} slotProps={{ htmlInput: { maxLength: 50 } }} onChange={(event) => set('senderPhone', event.target.value)} />
              <TextField label="Tracking number" value={form.trackingNumber} slotProps={{ htmlInput: { maxLength: 100 } }} onChange={(event) => set('trackingNumber', event.target.value)} />
              <TextField required multiline minRows={2} label="Description" value={form.description} slotProps={{ htmlInput: { maxLength: 2000 } }} onChange={(event) => set('description', event.target.value)} />
              <TextField select required label="Condition" value={form.itemCondition} onChange={(event) => set('itemCondition', event.target.value)}>
                {conditions.map((condition) => <MenuItem key={condition} value={condition}>{condition}</MenuItem>)}
              </TextField>
              <TextField multiline minRows={2} label="Notes" value={form.notes} slotProps={{ htmlInput: { maxLength: 2000 } }} onChange={(event) => set('notes', event.target.value)} />
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving || !form.senderName.trim() || !form.description.trim()}>{saving ? 'Saving…' : 'Save receipt'}</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  )
}
