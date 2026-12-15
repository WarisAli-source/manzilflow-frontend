import { useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, CircularProgress, IconButton, Stack, TextField, Tooltip, Typography,
} from '@mui/material'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded'
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded'
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded'
import { api, ApiError } from '../api'
import type { CustomerAuthUser } from '../types'
import { formatDateTime } from '../utils'

type Props = {
  onAuthenticated: (user: CustomerAuthUser) => void
  onCompanySignIn: () => void
  notice?: string
  colorMode: 'light' | 'dark'
  onToggleMode: () => void
}

type CustomerAuthStep = 'login' | 'login-code' | 'register' | 'verify' | 'forgot' | 'reset'

export default function CustomerAuthScreen({
  onAuthenticated, onCompanySignIn, notice, colorMode, onToggleMode,
}: Props) {
  const [step, setStep] = useState<CustomerAuthStep>('login')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [challengeExpiresAt, setChallengeExpiresAt] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  function changeStep(next: CustomerAuthStep) {
    setStep(next)
    setError('')
    setMessage('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')
    setMessage('')
    try {
      if (step === 'login') {
        const challenge = await api.customerLogin({ phoneNumber, password })
        setPhoneNumber(challenge.phoneNumber)
        setChallengeExpiresAt(challenge.expiresAt)
        setCode('')
        setStep('login-code')
        setMessage(`A sign-in code was sent to your email or phone ${challenge.phoneNumber}. It expires ${formatDateTime(challenge.expiresAt)}.`)
      } else if (step === 'login-code') {
        onAuthenticated(await api.customerVerifyLogin({ phoneNumber, code }))
      } else if (step === 'register') {
        const pending = await api.customerRegister({
          phoneNumber,
          email: email.trim() || undefined,
          password,
        })
        setPhoneNumber(pending.phoneNumber)
        setStep('verify')
        setMessage(`A verification code was sent to your email, or by SMS to ${pending.phoneNumber}. It expires ${new Date(pending.expiresAt).toLocaleString()}.`)
      } else if (step === 'verify') {
        onAuthenticated(await api.customerVerifyPhone({ phoneNumber, code }))
      } else if (step === 'forgot') {
        const response = await api.customerForgotPassword(phoneNumber)
        setStep('reset')
        setMessage(response.message)
      } else {
        await api.customerResetPassword({ phoneNumber, token: code, newPassword })
        setCode('')
        setNewPassword('')
        setStep('login')
        setMessage('Your password has been reset. Sign in with your new password.')
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function resendCode() {
    setLoading(true)
    setError('')
    setMessage('')
    try {
      if (step === 'login-code') {
        const challenge = await api.customerLogin({ phoneNumber, password })
        setChallengeExpiresAt(challenge.expiresAt)
        setCode('')
        setMessage(`A new sign-in code was requested. It expires ${formatDateTime(challenge.expiresAt)}.`)
      } else {
        await api.customerResendVerification(phoneNumber)
        setMessage('A new verification code has been requested.')
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to resend the verification code.')
    } finally {
      setLoading(false)
    }
  }

  const isPhoneStep = step === 'login' || step === 'register' || step === 'forgot'
  const title = step === 'login' ? 'Track your deliveries'
    : step === 'login-code' ? 'Verify your sign in'
      : step === 'register' ? 'Create a customer account'
        : step === 'verify' ? 'Verify your phone'
          : step === 'forgot' ? 'Reset your password' : 'Enter your reset code'

  return (
    <Box className="auth-page">
      <Box className="auth-brand-panel">
        <div className="brand-lockup brand-lockup-light">
          <span className="brand-mark"><LocalShippingRoundedIcon /></span>
          <span>manzil<span className="brand-accent">flow</span></span>
        </div>
        <Box className="auth-brand-content">
          <Typography className="auth-overline">YOUR DELIVERY, IN VIEW</Typography>
          <Typography className="auth-headline">Know where it is. Know when it arrives.</Typography>
          <Typography className="auth-copy">Follow shipment progress, receive your delivery confirmation code, and contact the delivery team from one secure place.</Typography>
          <Box className="auth-art" aria-hidden="true">
            <div className="route-line" />
            <div className="route-point point-one" />
            <div className="route-point point-two" />
            <div className="route-point point-three" />
            <div className="route-card"><LocalShippingRoundedIcon /><span>Your delivery, in motion</span><strong>SHIPMENT TRACKING</strong></div>
          </Box>
        </Box>
        <Typography className="auth-footer-copy">Your shipment details stay connected to your account.</Typography>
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
          <Button
            startIcon={<ArrowBackRoundedIcon />}
            onClick={step === 'login' ? onCompanySignIn : () => changeStep('login')}
            sx={{ mb: 2, px: 0 }}
          >
            {step === 'login' ? 'Company sign in' : 'Back to sign in'}
          </Button>
          <Typography className="auth-eyebrow">CUSTOMER PORTAL</Typography>
          <Typography variant="h3" component="h1" className="auth-title">{title}</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 3.5 }}>
            {step === 'login' ? 'Sign in with the phone number registered for your shipment.'
              : step === 'login-code' ? `Enter the six-digit code sent to your email or ${phoneNumber}. Expires ${formatDateTime(challengeExpiresAt)}.`
                : step === 'register' ? 'Use the phone number that received your shipment invitation.'
                  : step === 'verify' ? `Enter the six-digit code sent to your email or ${phoneNumber}.`
                    : step === 'forgot' ? 'We will send a reset code if an active account matches this phone number.'
                      : `Enter the code sent to your email or ${phoneNumber} and choose a new password.`}
          </Typography>
          {notice && <Alert severity="info" sx={{ mb: 2 }}>{notice}</Alert>}
          {message && <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert>}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Box component="form" onSubmit={(event) => void submit(event)}>
            <Stack spacing={2}>
              {isPhoneStep && (
                <TextField
                  required
                  fullWidth
                  label="Phone number"
                  placeholder="+14155552671"
                  autoComplete="tel"
                  value={phoneNumber}
                  onChange={(event) => setPhoneNumber(event.target.value)}
                  helperText="Include your country calling code."
                />
              )}
              {step === 'register' && (
                <TextField
                  fullWidth
                  label="Email (recommended)"
                  helperText="Your verification and sign-in codes are sent here, free and instantly. Without an email they go by SMS."
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              )}
              {(step === 'login' || step === 'register') && (
                <TextField
                  required
                  fullWidth
                  label="Password"
                  type="password"
                  autoComplete={step === 'login' ? 'current-password' : 'new-password'}
                  slotProps={{ htmlInput: { minLength: 8, maxLength: 72 } }}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              )}
              {(step === 'login-code' || step === 'verify' || step === 'reset') && (
                <TextField
                  required
                  fullWidth
                  label={step === 'login-code' ? 'Six-digit sign-in code' : step === 'verify' ? 'Verification code' : 'Password reset code'}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  slotProps={{ htmlInput: { maxLength: 6, pattern: '\\d{6}' } }}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              )}
              {step === 'reset' && (
                <TextField
                  required
                  fullWidth
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  slotProps={{ htmlInput: { minLength: 8, maxLength: 72 } }}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              )}
              <Button
                type="submit"
                fullWidth
                variant="contained"
                size="large"
                disabled={loading || ((step === 'login-code' || step === 'verify' || step === 'reset') && code.length !== 6)}
                endIcon={loading ? <CircularProgress size={18} color="inherit" /> : <ArrowForwardRoundedIcon />}
              >
                {loading ? 'Please wait…'
                  : step === 'login' ? 'Continue with phone'
                    : step === 'login-code' ? 'Verify and sign in'
                      : step === 'register' ? 'Create customer account'
                        : step === 'verify' ? 'Verify phone'
                          : step === 'forgot' ? 'Send reset code' : 'Reset password'}
              </Button>
              {(step === 'verify' || step === 'login-code') && (
                <Button type="button" disabled={loading} onClick={() => void resendCode()}>
                  {step === 'login-code' ? 'Request a new sign-in code' : 'Resend verification code'}
                </Button>
              )}
            </Stack>
          </Box>
          {step === 'login' && (
            <Stack direction="row" sx={{ mt: 2.5, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
              <Button size="small" onClick={() => changeStep('register')}>Create customer account</Button>
              <Button size="small" onClick={() => changeStep('forgot')}>Forgot password?</Button>
            </Stack>
          )}
          {step === 'forgot' && (
            <Button size="small" onClick={() => changeStep('register')} sx={{ mt: 2 }}>Need an account? Register</Button>
          )}
        </Box>
        <Typography className="auth-legal">© {new Date().getFullYear()} Manzilflow · Logistics, made visible.</Typography>
      </Box>
    </Box>
  )
}
