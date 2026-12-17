import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  Alert, AppBar, Avatar, Box, Button, CssBaseline, Divider, Drawer, IconButton, List, ListItemButton,
  ListItemIcon, ListItemText, Menu, MenuItem, Snackbar, Toolbar, Tooltip, Typography,
  useMediaQuery, useTheme,
} from '@mui/material'
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined'
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined'
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined'
import DirectionsCarOutlinedIcon from '@mui/icons-material/DirectionsCarOutlined'
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined'
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined'
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined'
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined'
import ReplayOutlinedIcon from '@mui/icons-material/ReplayOutlined'
import MapOutlinedIcon from '@mui/icons-material/MapOutlined'
import MoveToInboxOutlinedIcon from '@mui/icons-material/MoveToInboxOutlined'
import MenuRoundedIcon from '@mui/icons-material/MenuRounded'
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import AccountCircleOutlinedIcon from '@mui/icons-material/AccountCircleOutlined'
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded'
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded'
import { ThemeProvider, createTheme, type PaletteMode } from '@mui/material/styles'
import { api, setUnauthorizedHandler } from './api'
import type { AuthUser, CustomerAuthUser, InAppNotification, PlatformSession, Role } from './types'
import type { ManagementSection } from './pages/ManagementPage'
import NotificationCenter from './components/NotificationCenter'
import SoundToggle from './components/SoundToggle'
import GoJobAlertsProvider from './components/GoJobAlerts'
import { installAudioUnlock } from './sound'
import { initials, displayEmail } from './utils'
import './App.css'

const AuthScreen = lazy(() => import('./components/AuthScreen'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const ManagementPage = lazy(() => import('./pages/ManagementPage'))
const ShipmentsPage = lazy(() => import('./pages/ShipmentsPage'))
const InvoicesPage = lazy(() => import('./pages/InvoicesPage'))
const TrackingPage = lazy(() => import('./pages/TrackingPage'))
const CustomerPortalPage = lazy(() => import('./pages/CustomerPortalPage'))
const CustomerAuthScreen = lazy(() => import('./components/CustomerAuthScreen'))
const ConcernsPage = lazy(() => import('./pages/ConcernsPage'))
const ReturnsPage = lazy(() => import('./pages/ReturnsPage'))
const DispatchMapPage = lazy(() => import('./pages/DispatchMapPage'))
const InboundPage = lazy(() => import('./pages/InboundPage'))
import AnnouncementBanner from './components/AnnouncementBanner'
import ForcePasswordDialog from './components/ForcePasswordDialog'
const GrowthPage = lazy(() => import('./pages/GrowthPage'))
const GoDriverPage = lazy(() => import('./pages/GoDriverPage'))
const DriverToolsPage = lazy(() => import('./pages/DriverToolsPage'))
const DemoPage = lazy(() => import('./pages/DemoPage'))
const PlatformPage = lazy(() => import('./pages/PlatformPage'))

import BuildOutlinedIcon from '@mui/icons-material/BuildOutlined'
import TranslateRoundedIcon from '@mui/icons-material/TranslateRounded'
import { t, toggleLang } from './i18n'
import { DEMO_TOKEN, demoCustomer, demoStaff } from './demo'

const drawerWidth = 252
function createAppTheme(mode: PaletteMode) {
  const dark = mode === 'dark'
  return createTheme({
    palette: {
      mode,
      primary: { main: '#5878ec', dark: '#4566d8', light: '#dce5ff' },
      secondary: { main: '#9b8cff' },
      success: { main: '#42b994' },
      warning: { main: '#e4aa54' },
      error: { main: '#ed737b' },
      background: { default: dark ? '#101522' : '#f5f7fb', paper: dark ? '#171f2e' : '#ffffff' },
      text: { primary: dark ? '#edf2fb' : '#1d2939', secondary: dark ? '#a4b0c3' : '#687586' },
      divider: dark ? '#2b3548' : '#e9edf3',
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: '"DM Sans", "Segoe UI", Arial, sans-serif',
      h1: { fontWeight: 750, letterSpacing: '-0.045em' },
      h2: { fontWeight: 750, letterSpacing: '-0.045em' },
      h3: { fontWeight: 740, letterSpacing: '-0.04em' },
      h4: { fontWeight: 740, letterSpacing: '-0.035em' },
      h5: { fontWeight: 700, letterSpacing: '-0.025em' },
      h6: { fontWeight: 700, letterSpacing: '-0.015em' },
      button: { textTransform: 'none', fontWeight: 650 },
    },
    components: {
      MuiButton: { styleOverrides: { root: { borderRadius: 9, paddingInline: 16, minHeight: 40 } } },
      MuiTextField: { defaultProps: { size: 'medium' } },
      MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 9, backgroundColor: dark ? '#171f2e' : '#fff' } } },
      MuiCard: { styleOverrides: { root: { border: `1px solid ${dark ? '#2b3548' : '#e9edf3'}`, boxShadow: dark ? '0 2px 10px rgba(0, 0, 0, .12)' : '0 2px 8px rgba(27, 44, 75, 0.035)' } } },
      MuiTableCell: { styleOverrides: { head: { color: dark ? '#a2aec1' : '#7a8698', fontWeight: 650, fontSize: '0.72rem', letterSpacing: '0.045em', textTransform: 'uppercase', whiteSpace: 'nowrap' }, root: { borderColor: dark ? '#2b3548' : '#edf0f5' } } },
    },
  })
}

function ShiftButton({ token }: { token: string }) {
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => { api.raw<{ onShift: boolean }>('GET', '/shifts/current', undefined, token).then((r) => setOn(r.onShift)).catch(() => setOn(null)) }, [token])
  if (on === null) return null
  return <Button size="small" variant={on ? 'outlined' : 'contained'} onClick={() => api.raw('POST', on ? '/shifts/end' : '/shifts/start', undefined, token).then(() => setOn(!on)).catch(() => undefined)}>{t(on ? 'End shift' : 'Start shift')}</Button>
}

function readColorMode(): PaletteMode {
  try {
    return localStorage.getItem('manzilflow.colorMode') === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

type NavItem = { id: string; label: string; icon: typeof DashboardOutlinedIcon; roles: Role[]; group: string }
const navItems: NavItem[] = [
  { id: 'dashboard', label: 'Overview', icon: DashboardOutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER'], group: 'WORKSPACE' },
  { id: 'shipments', label: 'Shipments', icon: Inventory2OutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER', 'DRIVER'], group: 'WORKSPACE' },
  { id: 'dispatch-map', label: 'Dispatch map', icon: MapOutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER'], group: 'WORKSPACE' },
  { id: 'invoices', label: 'Invoices', icon: ReceiptLongOutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER'], group: 'WORKSPACE' },
  { id: 'driver-tools', label: 'Delivery tools', icon: ReplayOutlinedIcon, roles: ['DRIVER'], group: 'WORKSPACE' },
  { id: 'go-jobs', label: 'Go jobs', icon: LocalShippingOutlinedIcon, roles: ['DRIVER'], group: 'WORKSPACE' },
  { id: 'concerns', label: 'Customer concerns', icon: ReportProblemOutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER'], group: 'WORKSPACE' },
  { id: 'returns', label: 'Customer returns', icon: ReplayOutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER', 'DRIVER'], group: 'WORKSPACE' },
  { id: 'inbound', label: 'Inbound receiving', icon: MoveToInboxOutlinedIcon, roles: ['COMPANY_ADMIN'], group: 'WORKSPACE' },
  { id: 'track', label: 'Track shipment', icon: SearchRoundedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER'], group: 'WORKSPACE' },
  { id: 'growth', label: 'Business tools', icon: BuildOutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER'], group: 'WORKSPACE' },
  { id: 'users', label: 'Team members', icon: PeopleAltOutlinedIcon, roles: ['COMPANY_ADMIN'], group: 'MANAGE' },
  { id: 'drivers', label: 'Drivers', icon: LocalShippingOutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER'], group: 'MANAGE' },
  { id: 'vehicles', label: 'Vehicles', icon: DirectionsCarOutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER'], group: 'MANAGE' },
  { id: 'company', label: 'Company profile', icon: BusinessOutlinedIcon, roles: ['COMPANY_ADMIN', 'DISPATCHER'], group: 'MANAGE' },
]

function readAuth(): AuthUser | null {
  try {
    const stored = localStorage.getItem('manzilflow.auth')
    if (!stored) return null
    const parsed: unknown = JSON.parse(stored)
    if (
      typeof parsed === 'object'
      && parsed !== null
      && 'accessToken' in parsed && typeof parsed.accessToken === 'string'
      && 'companyId' in parsed && typeof parsed.companyId === 'number'
      && 'email' in parsed && typeof parsed.email === 'string'
      && 'firstName' in parsed && typeof parsed.firstName === 'string'
      && 'lastName' in parsed && typeof parsed.lastName === 'string'
      && 'role' in parsed && ['COMPANY_ADMIN', 'DISPATCHER', 'DRIVER'].includes(String(parsed.role))
    ) return parsed as AuthUser
  } catch {
    localStorage.removeItem('manzilflow.auth')
  }
  return null
}

function readCustomerAuth(): CustomerAuthUser | null {
  try {
    const stored = localStorage.getItem('manzilflow.customerAuth')
    if (!stored) return null
    const parsed: unknown = JSON.parse(stored)
    if (
      typeof parsed === 'object'
      && parsed !== null
      && 'accessToken' in parsed && typeof parsed.accessToken === 'string'
      && 'phoneNumber' in parsed && typeof parsed.phoneNumber === 'string'
      && 'role' in parsed && parsed.role === 'CUSTOMER'
    ) return parsed as CustomerAuthUser
  } catch {
    localStorage.removeItem('manzilflow.customerAuth')
  }
  return null
}

function readPlatformSession(): PlatformSession | null {
  try {
    const stored = localStorage.getItem('manzilflow.platform')
    if (!stored) return null
    const parsed: unknown = JSON.parse(stored)
    if (
      typeof parsed === 'object'
      && parsed !== null
      && 'accessToken' in parsed && typeof parsed.accessToken === 'string'
      && 'phoneNumber' in parsed && typeof parsed.phoneNumber === 'string'
      && 'role' in parsed && parsed.role === 'SUPER_ADMIN'
    ) return parsed as PlatformSession
  } catch {
    localStorage.removeItem('manzilflow.platform')
  }
  return null
}

function roleTitle(role: Role): string {
  return role === 'COMPANY_ADMIN' ? 'Company admin' : role === 'DISPATCHER' ? 'Dispatcher' : 'Driver'
}

export default function App() {
  const [mode, setMode] = useState<PaletteMode>(() => readColorMode())
  const theme = useMemo(() => createAppTheme(mode), [mode])
  const [user, setUser] = useState<AuthUser | null>(() => readAuth())
  const [customer, setCustomer] = useState<CustomerAuthUser | null>(() => readCustomerAuth())
  const [authAudience, setAuthAudience] = useState<'company' | 'customer'>(() =>
    window.location.pathname.startsWith('/customer') ? 'customer' : 'company',
  )
  const [customerNotice, setCustomerNotice] = useState('')
  const [platformSession, setPlatformSession] = useState<PlatformSession | null>(() => readPlatformSession())
  const [onPlatform, setOnPlatform] = useState(() => window.location.pathname.startsWith('/platform'))
  const [onDemo, setOnDemo] = useState(() => window.location.pathname === '/demo')
  const [activePage, setActivePage] = useState(() => {
    const path = window.location.pathname
    if (path === '/track' || path.startsWith('/track/')) return 'tracking'
    try {
      const resume = sessionStorage.getItem('manzilflow.resumePage')
      if (resume && readAuth()) return resume
    } catch { /* ignore */ }
    return readAuth()?.role === 'DRIVER' ? 'shipments' : 'dashboard'
  })
  useEffect(() => { try { sessionStorage.removeItem('manzilflow.resumePage') } catch { /* ignore */ } }, [])
  const [shipmentId, setShipmentId] = useState<number | undefined>()
  const [invoiceId, setInvoiceId] = useState<number | undefined>()
  const [returnId, setReturnId] = useState<number | undefined>()
  const [createShipment, setCreateShipment] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null)
  const [snackbar, setSnackbar] = useState('')
  const muiTheme = useTheme()
  const isMobile = useMediaQuery(muiTheme.breakpoints.down('md'))

  useEffect(() => {
    document.documentElement.dataset.theme = mode
  }, [mode])

  // Browsers only allow sound after a user gesture; unlock on first interaction.
  useEffect(() => installAudioUnlock(), [])

  const toggleColorMode = () => {
    const nextMode = mode === 'light' ? 'dark' : 'light'
    try {
      localStorage.setItem('manzilflow.colorMode', nextMode)
    } catch {
      setSnackbar('Theme changed for this session, but your preference could not be saved.')
    }
    setMode(nextMode)
  }

  useEffect(() => {
    setUnauthorizedHandler(() => {
      localStorage.removeItem('manzilflow.auth')
      localStorage.removeItem('manzilflow.customerAuth')
      localStorage.removeItem('manzilflow.platform')
      setUser(null)
      setCustomer(null)
      setPlatformSession(null)
      if (window.location.pathname.startsWith('/customer')) {
        setAuthAudience('customer')
        setCustomerNotice('Your session expired. Please sign in again.')
      } else {
        setSnackbar('Your session expired. Please sign in again.')
      }
    })
    return () => setUnauthorizedHandler(() => undefined)
  }, [])

  const allowedNavigation = useMemo(() => navItems.filter((item) => user && item.roles.includes(user.role)), [user])

  const navigate = (page: string) => {
    setMobileOpen(false)
    if (page === 'shipment-created') {
      setSnackbar('Shipment created successfully.')
      page = 'shipments'
    }
    setCreateShipment(page === 'create-shipment')
    if (page.startsWith('shipment:')) {
      setShipmentId(Number(page.split(':')[1]))
      setInvoiceId(undefined)
      setReturnId(undefined)
      setActivePage('shipments')
    } else if (page.startsWith('invoice:')) {
      setInvoiceId(Number(page.split(':')[1]))
      setShipmentId(undefined)
      setReturnId(undefined)
      setActivePage('invoices')
    } else if (page.startsWith('return:')) {
      setReturnId(Number(page.split(':')[1]))
      setShipmentId(undefined)
      setInvoiceId(undefined)
      setActivePage('returns')
    } else {
      setShipmentId(undefined)
      setInvoiceId(undefined)
      setReturnId(undefined)
      setActivePage(page === 'create-shipment' ? 'shipments' : page)
    }
    if (page !== 'tracking') window.history.replaceState({}, '', '/')
  }

  function handleStaffNotification(notification: InAppNotification) {
    if (notification.relatedId === null) return
    if (notification.relatedType === 'SHIPMENT') navigate(`shipment:${notification.relatedId}`)
    else if (notification.relatedType === 'CONCERN') navigate('concerns')
    else if (notification.relatedType === 'CUSTOMER_RETURN') navigate(`return:${notification.relatedId}`)
  }

  function authenticated(authUser: AuthUser) {
    localStorage.removeItem('manzilflow.customerAuth')
    setCustomer(null)
    setUser(authUser)
    setSnackbar('')
    localStorage.setItem('manzilflow.auth', JSON.stringify(authUser))
    setActivePage(authUser.role === 'DRIVER' ? 'shipments' : 'dashboard')
  }

  function customerAuthenticated(authUser: CustomerAuthUser) {
    localStorage.removeItem('manzilflow.auth')
    setUser(null)
    setCustomer(authUser)
    setCustomerNotice('')
    localStorage.setItem('manzilflow.customerAuth', JSON.stringify(authUser))
  }

  function openCustomerSignIn() {
    setAuthAudience('customer')
    setCustomerNotice('')
    window.history.pushState({}, '', '/customer')
  }

  function openCompanySignIn() {
    setAuthAudience('company')
    setCustomerNotice('')
    window.history.replaceState({}, '', '/')
  }

  function platformSignedIn(session: PlatformSession) {
    localStorage.setItem('manzilflow.platform', JSON.stringify(session))
    setPlatformSession(session)
  }

  function openWorkspace(workspaceUser: AuthUser, page: string) {
    authenticated(workspaceUser)
    setActivePage(page)
    setShipmentId(undefined)
    setInvoiceId(undefined)
    setReturnId(undefined)
    setCreateShipment(false)
    setOnPlatform(false)
    window.history.pushState({}, '', '/')
  }

  function backToPlatform() {
    localStorage.removeItem('manzilflow.auth')
    setUser(null)
    setOnPlatform(true)
    window.history.pushState({}, '', '/platform')
  }

  async function platformSignOut() {
    if (platformSession) await api.logout(platformSession.accessToken).catch(() => undefined)
    localStorage.removeItem('manzilflow.platform')
    setPlatformSession(null)
  }

  async function logout() {
    const activeUser = user
    setAccountAnchor(null)
    let serverConfirmed = true
    if (activeUser) {
      try {
        await api.logout(activeUser.accessToken)
      } catch {
        serverConfirmed = false
      }
    }
    localStorage.removeItem('manzilflow.auth')
    localStorage.removeItem('manzilflow.customerAuth')
    setUser(null)
    if (activeUser?.platformOperator) await platformSignOut()
    setSnackbar(serverConfirmed ? 'You have been signed out.' : 'Signed out on this device; server sign-out could not be confirmed.')
  }

  function pickDemo(who: 'admin' | 'driver' | 'customer') {
    setOnDemo(false)
    if (who === 'customer') {
      customerAuthenticated(demoCustomer)
      window.history.replaceState({}, '', '/customer')
    } else {
      authenticated(demoStaff(who === 'driver' ? 'DRIVER' : 'COMPANY_ADMIN'))
      window.history.replaceState({}, '', '/')
    }
  }

  function backToDemoMenu() {
    localStorage.removeItem('manzilflow.auth')
    localStorage.removeItem('manzilflow.customerAuth')
    setUser(null)
    setCustomer(null)
    showDemo(true)
  }

  const demoBackButton = (user?.accessToken === DEMO_TOKEN || customer?.accessToken === DEMO_TOKEN) ? (
    <Button
      variant="contained"
      color="secondary"
      startIcon={<ArrowBackRoundedIcon />}
      onClick={backToDemoMenu}
      sx={{ position: 'fixed', left: 16, bottom: 16, zIndex: 2000, boxShadow: 6 }}
    >
      Back to demo menu
    </Button>
  ) : null

  function showDemo(show: boolean) {
    setOnDemo(show)
    window.history.replaceState({}, '', show ? '/demo' : '/')
  }

  const trackPathMatch = window.location.pathname.match(/^\/track\/([^/]+)\/?$/)
  const isPublicTracking = activePage === 'tracking' || Boolean(trackPathMatch)
  const trackingNumber = trackPathMatch ? decodeURIComponent(trackPathMatch[1]) : ''

  if (isPublicTracking) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Suspense fallback={<Box className="app-loading">Loading shipment tracking…</Box>}>
          <TrackingPage key={trackingNumber || 'tracking'} initialNumber={trackingNumber} onExit={() => navigate(customer ? 'customer' : user ? 'dashboard' : 'auth')} mode={mode} onToggleMode={toggleColorMode} />
        </Suspense>
      </ThemeProvider>
    )
  }
  if (onDemo) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Suspense fallback={<Box className="app-loading">Loading the demo…</Box>}>
          <DemoPage onPick={pickDemo} onExit={() => showDemo(false)} />
        </Suspense>
      </ThemeProvider>
    )
  }
  if (onPlatform) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Suspense fallback={<Box className="app-loading">Loading super admin…</Box>}>
          <PlatformPage session={platformSession} onSignedIn={platformSignedIn} onSignOut={() => void platformSignOut()} onOpenWorkspace={openWorkspace} />
        </Suspense>
      </ThemeProvider>
    )
  }
  const customerPath = window.location.pathname.startsWith('/customer')
  if (customer || customerPath) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {demoBackButton}
        <Suspense fallback={<Box className="app-loading">Loading customer portal…</Box>}>
          {customer ? (
            <CustomerPortalPage
              user={customer}
              invitationToken={new URLSearchParams(window.location.search).get('token') ?? undefined}
              colorMode={mode}
              onToggleMode={toggleColorMode}
              onLogout={() => {
                localStorage.removeItem('manzilflow.customerAuth')
                setCustomer(null)
                setAuthAudience('customer')
                setCustomerNotice('You have been signed out.')
                window.history.replaceState({}, '', '/customer')
              }}
            />
          ) : (
            <CustomerAuthScreen
              onAuthenticated={customerAuthenticated}
              onCompanySignIn={openCompanySignIn}
              notice={customerNotice}
              colorMode={mode}
              onToggleMode={toggleColorMode}
            />
          )}
        </Suspense>
      </ThemeProvider>
    )
  }
  if (!user) {
    return <ThemeProvider theme={theme}><CssBaseline /><Suspense fallback={<Box className="app-loading">Loading Manzilflow…</Box>}>
      {authAudience === 'customer'
        ? <CustomerAuthScreen onAuthenticated={customerAuthenticated} onCompanySignIn={openCompanySignIn} notice={customerNotice} colorMode={mode} onToggleMode={toggleColorMode} />
        : <AuthScreen onAuthenticated={authenticated} onCustomerSignIn={openCustomerSignIn} onDemo={() => showDemo(true)} notice={snackbar} colorMode={mode} onToggleMode={toggleColorMode} />}
    </Suspense></ThemeProvider>
  }

  const activeTitle = allowedNavigation.find((item) => item.id === activePage)?.label
  const breadcrumbTitle = createShipment ? 'Create shipment' : shipmentId ? 'Shipment details' : invoiceId ? 'Invoice details' : activeTitle ?? 'Workspace'
  const mainContent = activePage === 'dashboard'
    ? <DashboardPage user={user} onNavigate={navigate} />
    : activePage === 'dispatch-map'
      ? <DispatchMapPage user={user} />
    : activePage === 'shipments'
      ? <ShipmentsPage key={createShipment ? 'create' : shipmentId ?? 'list'} user={user} shipmentId={shipmentId} create={createShipment} onNavigate={navigate} />
      : activePage === 'invoices'
        ? <InvoicesPage key={invoiceId ?? 'list'} user={user} invoiceId={invoiceId} onNavigate={navigate} />
        : activePage === 'returns'
          ? <ReturnsPage key={returnId ?? 'list'} user={user} initialReturnId={returnId} />
        : activePage === 'growth'
          ? <GrowthPage user={user} />
        : activePage === 'go-jobs'
          ? <GoDriverPage user={user} />
        : activePage === 'driver-tools'
          ? <DriverToolsPage user={user} />
        : activePage === 'track'
          ? <Suspense fallback={<Box className="app-loading">Loading shipment tracking…</Box>}><TrackingPage embedded mode={mode} onToggleMode={toggleColorMode} /></Suspense>
        : activePage === 'inbound'
          ? <InboundPage user={user} />
        : activePage === 'concerns'
          ? <ConcernsPage user={user} />
        : ['company', 'users', 'drivers', 'vehicles'].includes(activePage)
          ? <ManagementPage key={activePage} section={activePage as ManagementSection} user={user} />
          : <DashboardPage user={user} onNavigate={navigate} />

  const sidebar = (
    <Box className="sidebar-inner">
      <a href="/" className="brand-lockup app-brand" onClick={(event) => { event.preventDefault(); navigate(user.role === 'DRIVER' ? 'shipments' : 'dashboard') }}>
        <span className="brand-mark"><LocalShippingRoundedIcon /></span><span>manzil<span className="brand-accent">flow</span></span>
      </a>
      <Box className="workspace-switcher">
        <Box className="workspace-avatar">{user.firstName.substring(0, 1).toUpperCase()}</Box>
        <Box className="workspace-meta"><Typography variant="caption" color="text.secondary">YOUR WORKSPACE</Typography><Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{user.firstName} {user.lastName}</Typography></Box>
      </Box>
      <Box className="sidebar-nav">
        {(['WORKSPACE', 'MANAGE'] as const).map((group) => {
          const items = allowedNavigation.filter((item) => item.group === group)
          if (!items.length) return null
          return <Box key={group} sx={{ mb: 2.5 }}>
            <Typography className="nav-section-label">{t(group)}</Typography>
            <List disablePadding>
              {items.map((item) => {
                const Icon = item.icon
                const selected = activePage === item.id || (item.id === 'shipments' && Boolean(shipmentId)) || (item.id === 'returns' && Boolean(returnId))
                return <ListItemButton key={item.id} selected={selected} className="nav-item" onClick={() => navigate(item.id)}>
                  <ListItemIcon><Icon fontSize="small" /></ListItemIcon><ListItemText primary={t(item.label)} />
                </ListItemButton>
              })}
            </List>
          </Box>
        })}
      </Box>
      <Box className="sidebar-bottom">
        <Box className="help-card"><Typography variant="body2" sx={{ fontWeight: 700 }}>Need a hand?</Typography><Typography variant="caption" color="text.secondary">Your operation is in good hands.</Typography><Button size="small" component="a" href="mailto:support@manzilflow.com">Contact support</Button></Box>
        <Divider sx={{ my: 1.8 }} />
        <Button className="sidebar-user" onClick={(event) => setAccountAnchor(event.currentTarget)}>
          <Avatar className="user-avatar">{initials(user.firstName, user.lastName)}</Avatar>
          <Box sx={{ textAlign: 'left', minWidth: 0, flex: 1 }}><Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{user.firstName} {user.lastName}</Typography><Typography variant="caption" color="text.secondary">{roleTitle(user.role)}</Typography></Box>
          <AccountCircleOutlinedIcon fontSize="small" />
        </Button>
      </Box>
    </Box>
  )

  const shell = (
      <Box className="app-shell">
        {isMobile ? (
          <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }} sx={{ '& .MuiDrawer-paper': { width: drawerWidth } }}>{sidebar}</Drawer>
        ) : <Drawer variant="permanent" className="desktop-drawer" sx={{ width: drawerWidth, '& .MuiDrawer-paper': { width: drawerWidth } }}>{sidebar}</Drawer>}
        <Box component="main" className="app-main">
          <AppBar position="sticky" elevation={0} className="topbar">
            <Toolbar className="topbar-toolbar">
              {isMobile && <IconButton aria-label="Open navigation" onClick={() => setMobileOpen(true)} edge="start" sx={{ mr: 1 }}><MenuRoundedIcon /></IconButton>}
              <Box className="topbar-location">
                <Typography variant="caption" color="text.secondary">MANZILFLOW /</Typography>
                <Typography variant="body2" sx={{ fontWeight: 650 }}>{breadcrumbTitle}</Typography>
              </Box>
              <Box sx={{ flex: 1 }} />
              {user.role !== 'DRIVER' && <Tooltip title="Track a shipment"><IconButton aria-label="Track a shipment" onClick={() => navigate('track')}><SearchRoundedIcon /></IconButton></Tooltip>}
              {user.role === 'DRIVER' && <ShiftButton token={user.accessToken} />}
              <Tooltip title={t('Language')}><IconButton aria-label="Language" onClick={() => { try { sessionStorage.setItem('manzilflow.resumePage', activePage) } catch { /* ignore */ } toggleLang() }}><TranslateRoundedIcon /></IconButton></Tooltip>
              <SoundToggle />
              <NotificationCenter token={user.accessToken} onSelect={handleStaffNotification} />
              <Tooltip title={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`}>
                <IconButton aria-label={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`} onClick={toggleColorMode}>
                  {mode === 'light' ? <DarkModeRoundedIcon /> : <LightModeRoundedIcon />}
                </IconButton>
              </Tooltip>
              <Button className="topbar-account" onClick={(event) => setAccountAnchor(event.currentTarget)}>
                <Avatar className="user-avatar">{initials(user.firstName, user.lastName)}</Avatar>
                {!isMobile && <Typography variant="body2" sx={{ fontWeight: 650 }}>{user.firstName}</Typography>}
              </Button>
            </Toolbar>
          </AppBar>
          {user.platformOperator && <Alert severity="info" action={<Button color="inherit" size="small" onClick={backToPlatform}>Back to companies</Button>}>
            You are running this company as super admin.
          </Alert>}
          {demoBackButton}
          {user.mustChangePassword && (
            <ForcePasswordDialog
              token={user.accessToken}
              onDone={() => {
                const updated = { ...user, mustChangePassword: false }
                setUser(updated)
                localStorage.setItem('manzilflow.auth', JSON.stringify(updated))
                setSnackbar('Password updated.')
              }}
            />
          )}
          <AnnouncementBanner token={user.accessToken} />
          <Box className="page-content"><Suspense fallback={<Box className="app-loading">Loading your workspace…</Box>}>{mainContent}</Suspense></Box>
          <Box className="app-footer"><Typography variant="caption">© {new Date().getFullYear()} Manzilflow</Typography><Typography variant="caption">Moving business forward.</Typography></Box>
        </Box>
        <Menu anchorEl={accountAnchor} open={Boolean(accountAnchor)} onClose={() => setAccountAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
          <MenuItem disabled><Box><Typography variant="body2" sx={{ fontWeight: 700 }}>{user.firstName} {user.lastName}</Typography><Typography variant="caption" color="text.secondary">{displayEmail(user.email)}</Typography></Box></MenuItem>
          <Divider />
          {user.role !== 'DRIVER' && <MenuItem onClick={() => navigate('company')}><BusinessOutlinedIcon fontSize="small" sx={{ mr: 1.5 }} />Company profile</MenuItem>}
          <MenuItem onClick={() => void logout()}><LogoutRoundedIcon fontSize="small" sx={{ mr: 1.5 }} />{t('Sign out')}</MenuItem>
        </Menu>
        <Snackbar open={Boolean(snackbar)} autoHideDuration={4500} onClose={() => setSnackbar('')} message={snackbar} />
      </Box>
  )

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {user.role === 'DRIVER' ? (
        <GoJobAlertsProvider token={user.accessToken} onOpenJobs={() => navigate('go-jobs')}>
          {shell}
        </GoJobAlertsProvider>
      ) : shell}
    </ThemeProvider>
  )
}
