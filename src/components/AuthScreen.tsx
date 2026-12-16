import { useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, CircularProgress, Divider, IconButton, Link, Stack, TextField,
  Tooltip, Typography,
} from '@mui/material'
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded'
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded'
import { api, ApiError } from '../api'
import type { AuthUser, LoginChallenge, RegisterRequest } from '../types'
import { t, toggleLang } from '../i18n'
import { formatDateTime } from '../utils'

type Props = {
  onAuthenticated: (user: AuthUser) => void
  onCustomerSignIn: () => void
  notice?: string
  colorMode: 'light' | 'dark'
  onToggleMode: () => void
  onDemo: () => void
}

const registerDefaults: RegisterRequest = {
  companyName: '', companyEmail: '', companyPhone: '', gstNumber: '', address: '',
  firstName: '', lastName: '', email: '', password: '',
}

export default function AuthScreen({ onAuthenticated, onCustomerSignIn, notice, colorMode, onToggleMode, onDemo }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [values, setValues] = useState<RegisterRequest>({ ...registerDefaults })
  const [login, setLogin] = useState({ email: '', password: '' })
  const [loginChallenge, setLoginChallenge] = useState<LoginChallenge | null>(null)
  const [loginCode, setLoginCode] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [driverSignIn, setDriverSignIn] = useState(() => window.location.pathname === '/driver')
  const [driverPhone, setDriverPhone] = useState('')
  const [driverCodeSent, setDriverCodeSent] = useState(false)
  const [driverCode, setDriverCode] = useState('')

  const setField = (field: keyof RegisterRequest, value: string) => {
    setValues((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)
    try {
      if (mode === 'register') {
        onAuthenticated(await api.register(values))
      } else if (loginChallenge) {
        onAuthenticated(await api.verifyLogin({ email: loginChallenge.username, code: loginCode }))
        setLoginChallenge(null)
        setLoginCode('')
      } else {
        const challenge = await api.login(login)
        setLoginChallenge(challenge)
        setLoginCode('')
        setMessage(`A sign-in code was sent to ${challenge.username}. It expires ${formatDateTime(challenge.expiresAt)}.`)
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function resendLoginCode() {
    setError('')
    setMessage('')
    setLoading(true)
    try {
      const challenge = await api.login(login)
      setLoginChallenge(challenge)
      setLoginCode('')
      setMessage(`A new sign-in code was requested for ${challenge.username}. It expires ${formatDateTime(challenge.expiresAt)}.`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to request another sign-in code.')
    } finally {
      setLoading(false)
    }
  }

  const showDriverSignIn = (show: boolean) => {
    setDriverSignIn(show)
    setDriverCodeSent(false)
    setDriverCode('')
    setError('')
    setMessage('')
    window.history.replaceState({}, '', show ? '/driver' : '/')
  }

  async function requestDriverCode() {
    setError('')
    setMessage('')
    setLoading(true)
    try {
      await api.driverRequestCode(driverPhone)
      setDriverCodeSent(true)
      setDriverCode('')
      setMessage('If this number belongs to an active driver, a six-digit code is on its way.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to send a code.')
    } finally {
      setLoading(false)
    }
  }

  async function submitDriver(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!driverCodeSent) {
      await requestDriverCode()
      return
    }
    setError('')
    setLoading(true)
    try {
      const signedIn = await api.driverVerify(driverPhone, driverCode)
      window.history.replaceState({}, '', '/')
      onAuthenticated(signedIn)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to sign in.')
    } finally {
      setLoading(false)
    }
  }

  const toggleMode = (next: 'login' | 'register') => {
    setMode(next)
    setLoginChallenge(null)
    setLoginCode('')
    setError('')
    setMessage('')
  }

  return (
    <Box className="auth-page">
      <Box className="auth-brand-panel">
        <div className="brand-lockup brand-lockup-light">
          <span className="brand-mark"><LocalShippingRoundedIcon /></span>
          <span>manzil<span className="brand-accent">flow</span></span>
        </div>
        <Box className="auth-brand-content">
          <Typography className="auth-overline">ONE CLEAR ROUTE</Typography>
          <Typography className="auth-headline">Move every delivery forward.</Typography>
          <Typography className="auth-copy">A calmer, clearer way to keep your entire operation moving — from first mile to final signature.</Typography>
          <Box className="auth-art" aria-hidden="true">
            <div className="route-line" />
            <div className="route-point point-one" />
            <div className="route-point point-two" />
            <div className="route-point point-three" />
            <div className="route-card"><LocalShippingRoundedIcon /><span>Every shipment, in motion</span><strong>LIVE OPERATIONS</strong></div>
          </Box>
        </Box>
        <Typography className="auth-footer-copy">Built for the people who keep the world moving.</Typography>
      </Box>

      <Box className="auth-form-panel">
        <Tooltip title={`Switch to ${colorMode === 'light' ? 'dark' : 'light'} mode`}>
          <IconButton
            className="auth-theme-toggle"
            aria-label={`Switch to ${colorMode === 'light' ? 'dark' : 'light'} mode`}
            onClick={onToggleMode}
          >
            {colorMode === 'light' ? <DarkModeRoundedIcon /> : <LightModeRoundedIcon />}
          </IconButton>
        </Tooltip>
        <Box className="auth-mobile-brand brand-lockup">
          <span className="brand-mark"><LocalShippingRoundedIcon /></span>
          <span>manzil<span className="brand-accent">flow</span></span>
        </Box>
        <Box className="auth-form-wrap">
          {driverSignIn ? <>
            <Typography className="auth-eyebrow">DRIVER</Typography>
            <Typography variant="h3" component="h1" className="auth-title">Sign in with your phone</Typography>
            <Typography color="text.secondary" sx={{ mt: 1, mb: 3.5 }}>
              {driverCodeSent ? `Enter the six-digit code sent to ${driverPhone}.` : 'Use the mobile number your company added for you.'}
            </Typography>
            {message && <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert>}
            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
            <Box component="form" onSubmit={submitDriver}>
              <Stack spacing={2.25}>
                {!driverCodeSent
                  ? <TextField required fullWidth label="Mobile number" type="tel" autoComplete="tel" value={driverPhone} onChange={(event) => setDriverPhone(event.target.value)} />
                  : <TextField required fullWidth autoFocus label="6-digit OTP" inputMode="numeric" autoComplete="one-time-code" value={driverCode} onChange={(event) => setDriverCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />}
                <Button type="submit" fullWidth variant="contained" size="large" disabled={loading || (driverCodeSent && driverCode.length !== 6)} endIcon={loading ? <CircularProgress size={18} color="inherit" /> : <ArrowForwardRoundedIcon />}>
                  {driverCodeSent ? 'Verify and sign in' : 'Send code'}
                </Button>
                {driverCodeSent && <Button type="button" disabled={loading} onClick={() => void requestDriverCode()}>Request a new code</Button>}
                {driverCodeSent && <Button type="button" disabled={loading} onClick={() => showDriverSignIn(true)}>Use a different number</Button>}
                <Button type="button" disabled={loading} onClick={() => showDriverSignIn(false)}>Back to company sign in</Button>
              </Stack>
            </Box>
          </> : <>
          <Typography className="auth-eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'GET STARTED'}</Typography>
          <Typography variant="h3" component="h1" className="auth-title">
            {mode === 'login' ? t('Sign in to your account') : 'Create your workspace'}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 3.5 }}>
            {mode === 'login'
              ? loginChallenge ? `Enter the six-digit code sent to ${loginChallenge.username}.`
                : 'Your operation is ready when you are.'
              : 'Set up your company and bring your team together.'}
          </Typography>
          {notice && <Alert severity="info" sx={{ mb: 2 }}>{notice}</Alert>}
          {message && <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert>}
          <Stack direction="row" spacing={1} className="auth-tabs" role="tablist" aria-label="Account options">
            <Button role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'auth-tab active' : 'auth-tab'} onClick={() => toggleMode('login')}>Sign in</Button>
            <Button role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'auth-tab active' : 'auth-tab'} onClick={() => toggleMode('register')}>Create account</Button>
          </Stack>
          {error && <Alert severity="error" sx={{ mt: 2.5 }}>{error}</Alert>}
          <Box component="form" onSubmit={submit} sx={{ mt: 2.5 }}>
            {mode === 'login' && !loginChallenge ? (
              <Stack spacing={2.25}>
                <TextField required fullWidth label="Work email" type="email" autoComplete="email" value={login.email} onChange={(event) => setLogin((current) => ({ ...current, email: event.target.value }))} />
                <TextField required fullWidth label="Password" type="password" autoComplete="current-password" value={login.password} onChange={(event) => setLogin((current) => ({ ...current, password: event.target.value }))} />
                <Button type="submit" fullWidth variant="contained" size="large" disabled={loading} endIcon={loading ? <CircularProgress size={18} color="inherit" /> : <ArrowForwardRoundedIcon />} sx={{ mt: 0.5 }}>
                  {loading ? 'Checking credentials…' : 'Continue with email'}
                </Button>
              </Stack>
            ) : mode === 'login' ? (
              <Stack spacing={2.25}>
                <TextField
                  required
                  fullWidth
                  label="Six-digit sign-in code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  slotProps={{ htmlInput: { pattern: '\\d{6}', title: 'Enter the 6-digit OTP' } }}
                  value={loginCode}
                  onChange={(event) => setLoginCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <Button type="submit" fullWidth variant="contained" size="large" disabled={loading || loginCode.length !== 6} endIcon={loading ? <CircularProgress size={18} color="inherit" /> : <ArrowForwardRoundedIcon />}>
                  {loading ? 'Verifying…' : 'Verify and sign in'}
                </Button>
                <Button type="button" disabled={loading} onClick={() => void resendLoginCode()}>Request a new code</Button>
                <Button type="button" disabled={loading} onClick={() => { setLoginChallenge(null); setLoginCode(''); setMessage(''); setError('') }}>Use a different account</Button>
              </Stack>
            ) : (
              <Stack spacing={2}>
                <Typography className="form-section-label">COMPANY DETAILS</Typography>
                <TextField required fullWidth label="Company name" value={values.companyName} onChange={(event) => setField('companyName', event.target.value)} />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField required fullWidth label="Company email" type="email" value={values.companyEmail} onChange={(event) => setField('companyEmail', event.target.value)} />
                  <TextField required fullWidth label="Company phone" value={values.companyPhone} onChange={(event) => setField('companyPhone', event.target.value)} />
                </Stack>
                <TextField fullWidth label="GST number (optional)" value={values.gstNumber} onChange={(event) => setField('gstNumber', event.target.value)} />
                <TextField required fullWidth label="Business address" value={values.address} onChange={(event) => setField('address', event.target.value)} />
                <Divider sx={{ my: 1 }} />
                <Typography className="form-section-label">YOUR ADMIN ACCOUNT</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField required fullWidth label="First name" value={values.firstName} onChange={(event) => setField('firstName', event.target.value)} />
                  <TextField required fullWidth label="Last name" value={values.lastName} onChange={(event) => setField('lastName', event.target.value)} />
                </Stack>
                <TextField required fullWidth label="Admin email" type="email" autoComplete="email" value={values.email} onChange={(event) => setField('email', event.target.value)} />
                <TextField required fullWidth label="Password" type="password" autoComplete="new-password" slotProps={{ htmlInput: { minLength: 8 } }} helperText="Use at least 8 characters." value={values.password} onChange={(event) => setField('password', event.target.value)} />
                <Button type="submit" fullWidth variant="contained" size="large" disabled={loading} endIcon={loading ? <CircularProgress size={18} color="inherit" /> : <ArrowForwardRoundedIcon />} sx={{ mt: 1 }}>
                  {loading ? 'Creating workspace…' : 'Create company account'}
                </Button>
              </Stack>
            )}
          </Box>
          {mode === 'login' && !loginChallenge && (
            <Stack spacing={1.2} sx={{ mt: 3, alignItems: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                New to Manzilflow?{' '}
                <Link component="button" type="button" underline="hover" onClick={() => toggleMode('register')}>Register your company</Link>
              </Typography>
              <Button size="small" onClick={toggleLang}>{t('Language')}: English / हिन्दी</Button>
              <Button variant="outlined" onClick={onDemo}>Explore the demo (no sign-in)</Button>
              <Typography variant="body2" color="text.secondary">
                Driver?{' '}
                <Link component="button" type="button" underline="hover" onClick={() => showDriverSignIn(true)}>Sign in with your phone</Link>
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Receiving a shipment?{' '}
                <Link component="button" type="button" underline="hover" onClick={onCustomerSignIn}>Open customer tracking</Link>
              </Typography>
            </Stack>
          )}
          </>}
        </Box>
        <Typography className="auth-legal">© {new Date().getFullYear()} Manzilflow · Logistics, made visible.</Typography>
      </Box>
    </Box>
  )
}
