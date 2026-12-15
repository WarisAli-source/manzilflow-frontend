import { useState } from 'react'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, TextField } from '@mui/material'
import { api } from '../api'

/** Blocks the app until a user replaces the temporary password an admin set for them. */
export default function ForcePasswordDialog({ token, onDone }: { token: string; onDone: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setError('')
    if (next.length < 8) { setError('New password must be at least 8 characters.'); return }
    if (next !== confirm) { setError('The two new passwords do not match.'); return }
    setBusy(true)
    try {
      await api.raw('POST', '/account/password', { currentPassword: current, newPassword: next }, token)
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open fullWidth maxWidth="xs">
      <DialogTitle>Set your own password</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          You signed in with a temporary password from your administrator. Choose a new one to continue.
        </DialogContentText>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Temporary password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          <TextField label="New password" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="contained" disabled={busy || !current || !next} onClick={() => void submit()}>Save password</Button>
      </DialogActions>
    </Dialog>
  )
}
