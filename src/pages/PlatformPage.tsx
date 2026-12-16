import { useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Container,
  Stack, TextField, Typography,
} from '@mui/material'
import { api, ApiError } from '../api'
import type { AuthUser, PlatformSession } from '../types'
import PlatformConsole from './PlatformConsole'

type Props = {
  session: PlatformSession | null
  onSignedIn: (session: PlatformSession) => void
  onSignOut: () => void
  onOpenWorkspace: (user: AuthUser, page: string) => void
}

function message(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.'
}

export default function PlatformPage({ session, onSignedIn, onSignOut, onOpenWorkspace }: Props) {
  if (session) return <PlatformConsole session={session} onSignOut={onSignOut} onOpenWorkspace={onOpenWorkspace} />
  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Box sx={{ mb: 2 }}>
        <Typography variant="caption" color="text.secondary">MANZILFLOW</Typography>
        <Typography variant="h5" component="h1">Super admin</Typography>
      </Box>
      <SignIn onSignedIn={onSignedIn} />
    </Container>
  )
}

function SignIn({ onSignedIn }: { onSignedIn: Props['onSignedIn'] }) {
  const [phoneNumber, setPhoneNumber] = useState('+91')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (caught) {
      setError(message(caught))
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (sent) {
        onSignedIn(await api.platformVerify(phoneNumber.trim(), code.trim()))
      } else {
        await api.platformRequestCode(phoneNumber.trim())
        setSent(true)
      }
    })
  }

  return (
    <Card>
      <CardContent>
        <Stack component="form" spacing={2} onSubmit={submit}>
          {error && <Alert severity="error">{error}</Alert>}
          {sent && <Alert severity="info">If this number is registered, a 6-digit code has been sent to it.</Alert>}
          <TextField required label="Phone number" type="tel" autoComplete="tel" helperText="With country code, for example +919800000000"
            value={phoneNumber} disabled={sent} onChange={(event) => setPhoneNumber(event.target.value)} />
          {sent && <TextField required autoFocus label="6-digit OTP" autoComplete="one-time-code"
            slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '\\d{6}' } }}
            value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />}
          <Button type="submit" variant="contained" size="large" disabled={busy}>
            {busy ? 'Please wait…' : sent ? 'Sign in' : 'Send code'}
          </Button>
          {sent && <Button disabled={busy} onClick={() => { setSent(false); setCode('') }}>Change number or resend</Button>}
        </Stack>
      </CardContent>
    </Card>
  )
}
