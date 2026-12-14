import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  Grid, IconButton, InputAdornment, MenuItem, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { api, ApiError } from '../api'
import type {
  AuthUser, Invoice, InvoiceAuditHistory, InvoiceInput, PaymentMethod, PaymentReceipt, PaymentStatus,
  RecordPaymentInput, Shipment,
} from '../types'
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusChip } from '../components/common'
import { formatCurrency, formatDate, formatDateTime } from '../utils'

type Props = { user: AuthUser; invoiceId?: number; onNavigate: (page: string) => void }
const dateToday = new Date().toISOString().slice(0, 10)

export default function InvoicesPage({ user, invoiceId, onNavigate }: Props) {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [invoice, setInvoice] = useState<Invoice | null>(null)
  const [payments, setPayments] = useState<PaymentReceipt[]>([])
  const [auditHistory, setAuditHistory] = useState<InvoiceAuditHistory[]>([])
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [shipmentOptionPage, setShipmentOptionPage] = useState(0)
  const [shipmentOptionTotalPages, setShipmentOptionTotalPages] = useState(0)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'ALL'>('ALL')
  const [downloadingId, setDownloadingId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [taxMode, setTaxMode] = useState<'amount' | 'rate'>('amount')
  const [form, setForm] = useState<InvoiceInput>({ shipmentId: 0, invoiceDate: dateToday, amount: 0, tax: 0 })
  const [paymentForm, setPaymentForm] = useState<RecordPaymentInput>({
    amount: 0,
    paymentDate: dateToday,
    paymentMethod: 'BANK_TRANSFER',
    reference: '',
  })
  const isAdmin = user.role === 'COMPANY_ADMIN'

  const loadList = useCallback(async () => {
    try {
      const result = await api.invoices(user.accessToken)
      setInvoices(result)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load invoices.')
    } finally {
      setLoading(false)
    }
  }, [user.accessToken])

  const loadInvoice = useCallback(async () => {
    if (!invoiceId) return
    try {
      const [result, paymentList, history] = await Promise.all([
        api.invoice(invoiceId, user.accessToken),
        api.invoicePayments(invoiceId, user.accessToken),
        api.invoiceHistory(invoiceId, user.accessToken),
      ])
      setInvoice(result)
      setPayments(paymentList)
      setAuditHistory(history)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load invoice details.')
    } finally {
      setLoading(false)
    }
  }, [invoiceId, user.accessToken])

  useEffect(() => {
    void Promise.resolve().then(() => invoiceId ? loadInvoice() : loadList())
  }, [invoiceId, loadInvoice, loadList])

  const availableShipments = useMemo(() => {
    const invoicedIds = new Set(invoices.map((item) => item.shipmentId))
    return shipments.filter((item) => !invoicedIds.has(item.id))
  }, [invoices, shipments])

  const filteredInvoices = useMemo(() => {
    const search = query.trim().toLowerCase()
    return invoices.filter((item) => {
      const matchesStatus = statusFilter === 'ALL' || item.paymentStatus === statusFilter
      const matchesSearch = !search || [item.invoiceNumber, item.shipmentNumber].some((value) => value.toLowerCase().includes(search))
      return matchesStatus && matchesSearch
    })
  }, [invoices, query, statusFilter])

  const paymentSummary = useMemo(() => {
    const balances = new Map<string, number>()
    invoices.forEach((item) => balances.set(item.currencyCode, (balances.get(item.currencyCode) ?? 0) + item.balanceDue))
    return {
      pending: invoices.filter((item) => item.paymentStatus === 'PENDING').length,
      overdue: invoices.filter((item) => item.paymentStatus === 'OVERDUE').length,
      paid: invoices.filter((item) => item.paymentStatus === 'PAID').length,
      unpaidAmount: Array.from(balances, ([currency, amount]) => formatCurrency(amount, currency)).join(' · '),
    }
  }, [invoices])

  async function downloadPdf(target: Invoice) {
    setDownloadingId(target.id)
    setError('')
    setNotice('')
    try {
      const url = URL.createObjectURL(await api.invoicePdf(target.id, user.accessToken))
      const link = document.createElement('a')
      link.href = url
      link.download = `${target.invoiceNumber}.pdf`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setNotice(`Downloaded ${target.invoiceNumber}.pdf.`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to prepare the invoice PDF.')
    } finally {
      setDownloadingId(null)
    }
  }

  async function openCreate() {
    setError('')
    try {
      const [invoiceList, shipmentPage] = await Promise.all([
        api.invoices(user.accessToken),
        api.shipments(user.accessToken, 0),
      ])
      setInvoices(invoiceList)
      setShipments(shipmentPage.content)
      setShipmentOptionPage(shipmentPage.number)
      setShipmentOptionTotalPages(shipmentPage.totalPages)
      setForm({ shipmentId: 0, invoiceDate: dateToday, amount: 0, tax: 0 })
      setTaxMode('amount')
      setCreateOpen(true)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load invoice options.')
    }
  }

  async function loadShipmentOptions(page: number) {
    setError('')
    try {
      const shipmentPage = await api.shipments(user.accessToken, page)
      setShipments(shipmentPage.content)
      setShipmentOptionPage(shipmentPage.number)
      setShipmentOptionTotalPages(shipmentPage.totalPages)
      setForm((current) => ({ ...current, shipmentId: 0 }))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load shipment options.')
    }
  }

  async function createInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const request = {
        ...form,
        tax: taxMode === 'amount' ? form.tax : undefined,
        taxRate: taxMode === 'rate' ? form.tax : undefined,
      }
      const result = await api.createInvoice(request, user.accessToken)
      setCreateOpen(false)
      setNotice(`Invoice ${result.invoiceNumber} created.`)
      await loadList()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to create invoice.')
    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(status: PaymentStatus) {
    if (!invoice) return
    setSaving(true)
    setError('')
    try {
      const result = await api.updatePaymentStatus(invoice.id, status, user.accessToken)
      setInvoice(result)
      setNotice(`Payment status changed to ${status.toLowerCase()}.`)
      await loadInvoice()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to update payment status.')
    } finally {
      setSaving(false)
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!invoice) return
    if (paymentForm.amount <= 0 || paymentForm.amount > invoice.balanceDue) {
      setError(`Enter an amount greater than zero and no more than ${formatCurrency(invoice.balanceDue, invoice.currencyCode)}.`)
      return
    }
    setSaving(true)
    setError('')
    try {
      const receipt = await api.recordInvoicePayment(invoice.id, paymentForm, user.accessToken)
      setPaymentOpen(false)
      setNotice(`Payment recorded. Receipt ${receipt.receiptNumber}.`)
      await loadInvoice()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to record this payment.')
    } finally {
      setSaving(false)
    }
  }
  if (invoiceId) {
    if (loading) return <LoadingState label="Loading invoice…" />
    if (!invoice) return <Box><Button className="back-button" startIcon={<ArrowBackRoundedIcon />} onClick={() => onNavigate('invoices')}>Back to invoices</Button>{error ? <ErrorState message={error} retry={() => void loadInvoice()} /> : null}</Box>
    const statuses: PaymentStatus[] = invoice.paymentStatus === 'PAID'
      ? []
      : invoice.paymentStatus === 'OVERDUE' ? ['PAID'] : ['PAID', 'OVERDUE']
    return (
      <Box>
        <Button className="back-button" startIcon={<ArrowBackRoundedIcon />} onClick={() => onNavigate('invoices')}>Back to invoices</Button>
        <PageHeader
          eyebrow={`INVOICE · ${invoice.invoiceNumber}`}
          title={invoice.invoiceNumber}
          description={`Created ${formatDateTime(invoice.createdAt)}`}
          action={<Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            <Button variant="outlined" startIcon={<DownloadRoundedIcon />} disabled={downloadingId === invoice.id} onClick={() => void downloadPdf(invoice)}>
              {downloadingId === invoice.id ? 'Preparing PDF…' : 'Download PDF'}
            </Button>
            {isAdmin && invoice.balanceDue > 0 && <Button variant="contained" onClick={() => {
              setError('')
              setPaymentForm({ amount: invoice.balanceDue, paymentDate: dateToday, paymentMethod: 'BANK_TRANSFER', reference: '' })
              setPaymentOpen(true)
            }}>Record payment</Button>}
            {isAdmin && statuses.map((status) => <Button key={status} variant={status === 'PAID' ? 'contained' : 'outlined'} color={status === 'OVERDUE' ? 'error' : 'primary'} disabled={saving} onClick={() => void changeStatus(status)}>{status === 'PAID' ? 'Mark as paid' : 'Mark overdue'}</Button>)}
          </Stack>}
        />
        {notice && <Alert severity="success" sx={{ mb: 2.5 }} onClose={() => setNotice('')}>{notice}</Alert>}
        {error && <Box sx={{ mb: 2.5 }}><ErrorState message={error} /></Box>}
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 8 }}>
            <Card className="content-card invoice-detail-card"><CardContent>
              <Box className="invoice-total-banner"><Box><Typography variant="body2">Invoice total</Typography><Typography variant="h3" className="invoice-total">{formatCurrency(invoice.totalAmount, invoice.currencyCode)}</Typography></Box><StatusChip status={invoice.paymentStatus} /></Box>
              <Divider sx={{ my: 2.5 }} />
              <Grid container spacing={3}>
                <InvoiceValue label="Invoice number" value={invoice.invoiceNumber} />
                <InvoiceValue label="Shipment reference" value={invoice.shipmentNumber} />
                <InvoiceValue label="Invoice date" value={formatDate(invoice.invoiceDate)} />
                <InvoiceValue label="Due date" value={formatDate(invoice.dueDate)} />
                <InvoiceValue label="Payment status" value={invoice.paymentStatus} />
                <InvoiceValue label="Subtotal" value={formatCurrency(invoice.amount, invoice.currencyCode)} />
                <InvoiceValue label="Tax" value={formatCurrency(invoice.tax, invoice.currencyCode)} />
                <InvoiceValue label="Paid" value={formatCurrency(invoice.paidAmount, invoice.currencyCode)} />
                <InvoiceValue label="Balance due" value={formatCurrency(invoice.balanceDue, invoice.currencyCode)} />
              </Grid>
            </CardContent></Card>
            <Card className="content-card" sx={{ mt: 2.5 }}><CardContent><Typography variant="h6">Billing summary</Typography><Stack spacing={1.6} sx={{ mt: 2 }}>
              <Box className="invoice-line"><Typography color="text.secondary">Shipment charges</Typography><Typography>{formatCurrency(invoice.amount, invoice.currencyCode)}</Typography></Box>
              <Box className="invoice-line"><Typography color="text.secondary">Tax</Typography><Typography>{formatCurrency(invoice.tax, invoice.currencyCode)}</Typography></Box>
              <Box className="invoice-line"><Typography color="text.secondary">Paid to date</Typography><Typography>{formatCurrency(invoice.paidAmount, invoice.currencyCode)}</Typography></Box>
              <Divider />
              <Box className="invoice-line"><Typography sx={{ fontWeight: 700 }}>Balance due</Typography><Typography sx={{ fontWeight: 700 }}>{formatCurrency(invoice.balanceDue, invoice.currencyCode)}</Typography></Box>
            </Stack></CardContent></Card>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Card className="content-card"><CardContent>
              <Typography variant="h6">Payment receipts</Typography>
              {payments.length === 0 ? <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Recorded payments will appear here.</Typography> : (
                <Stack divider={<Divider />} sx={{ mt: 1.5 }}>
                  {payments.map((payment) => <Box key={payment.id} sx={{ py: 1.3 }}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}><Typography variant="body2" sx={{ fontWeight: 700 }}>{payment.receiptNumber}</Typography><Typography variant="body2" sx={{ fontWeight: 700 }}>{formatCurrency(payment.amount, payment.currencyCode)}</Typography></Stack>
                    <Typography variant="caption" color="text.secondary">{formatDate(payment.paymentDate)} · {payment.paymentMethod.replaceAll('_', ' ')}</Typography>
                    {payment.reference && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Reference: {payment.reference}</Typography>}
                  </Box>)}
                </Stack>
              )}
            </CardContent></Card>
            <Card className="content-card" sx={{ mt: 2.5 }}><CardContent>
              <Typography variant="h6">Invoice activity</Typography>
              <Stack className="payment-activity">
                <span className="timeline-dot current" />
                <Box><Typography sx={{ fontWeight: 650 }}>Invoice created</Typography><Typography variant="body2" color="text.secondary">{formatDateTime(invoice.createdAt)}</Typography></Box>
              </Stack>
              {auditHistory.length > 0 && <Stack divider={<Divider />} sx={{ mt: 1.5 }}>
                {auditHistory.map((item, index) => <Box key={`${item.changedAt}-${item.action}-${index}`} sx={{ py: 1.2 }}>
                  <Typography variant="body2" sx={{ fontWeight: 650 }}>{item.action.replaceAll('_', ' ')}</Typography>
                  {item.details && <Typography variant="body2" color="text.secondary">{item.details}</Typography>}
                  {(item.oldStatus || item.newStatus) && <Typography variant="caption" color="text.secondary">{item.oldStatus ?? '—'} → {item.newStatus ?? '—'}</Typography>}
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{formatDateTime(item.changedAt)}</Typography>
                </Box>)}
              </Stack>}
            </CardContent></Card>
          </Grid>
        </Grid>
      </Box>
    )
  }

  return (
    <Box>
      <PageHeader eyebrow="BILLING & PAYMENTS" title="Invoices" description="Keep shipment billing clear and payment status up to date." action={isAdmin && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => void openCreate()}>Create invoice</Button>} />
      {notice && <Alert severity="success" sx={{ mb: 2.5 }} onClose={() => setNotice('')}>{notice}</Alert>}
      {error && <Box sx={{ mb: 2.5 }}><ErrorState message={error} retry={() => { setLoading(true); setError(''); void loadList() }} /></Box>}
      {invoices.length > 0 && <Grid container spacing={1.5} sx={{ mb: 2 }}>
        <Grid size={{ xs: 6, md: 3 }}><Card className="invoice-summary-card"><Typography variant="caption" color="text.secondary">UNPAID AMOUNT</Typography><Typography variant="h6">{paymentSummary.unpaidAmount || '—'}</Typography></Card></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Card className="invoice-summary-card"><Typography variant="caption" color="text.secondary">PENDING</Typography><Typography variant="h6">{paymentSummary.pending}</Typography></Card></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Card className="invoice-summary-card"><Typography variant="caption" color="text.secondary">OVERDUE</Typography><Typography variant="h6" color="error.main">{paymentSummary.overdue}</Typography></Card></Grid>
        <Grid size={{ xs: 6, md: 3 }}><Card className="invoice-summary-card"><Typography variant="caption" color="text.secondary">PAID</Typography><Typography variant="h6" color="success.main">{paymentSummary.paid}</Typography></Card></Grid>
      </Grid>}
      <Card className="content-card">
        <Box className="invoice-list-toolbar">
          <TextField
            size="small"
            placeholder="Search invoice or shipment…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }}
            sx={{ width: { xs: '100%', sm: 300 } }}
          />
          <ToggleButtonGroup
            size="small"
            exclusive
            value={statusFilter}
            onChange={(_, value: PaymentStatus | 'ALL' | null) => { if (value) setStatusFilter(value) }}
            aria-label="Filter invoices by payment status"
          >
            <ToggleButton value="ALL" aria-label="All invoices">All</ToggleButton>
            <ToggleButton value="PENDING" aria-label="Pending invoices">Pending</ToggleButton>
            <ToggleButton value="PARTIALLY_PAID" aria-label="Partially paid invoices">Partial</ToggleButton>
            <ToggleButton value="OVERDUE" aria-label="Overdue invoices">Overdue</ToggleButton>
            <ToggleButton value="PAID" aria-label="Paid invoices">Paid</ToggleButton>
          </ToggleButtonGroup>
        </Box>
        {loading ? <LoadingState label="Loading invoices…" /> : invoices.length === 0 ? (
          <EmptyState title="No invoices yet" description={isAdmin ? 'Create an invoice from a completed or active shipment to get started.' : 'Invoices generated by your administrator will appear here.'} action={isAdmin && <Button variant="contained" onClick={() => void openCreate()}>Create invoice</Button>} />
        ) : filteredInvoices.length === 0 ? (
          <EmptyState title="No matching invoices" description="Try a different invoice or shipment number, or choose another payment status." />
        ) : (
          <Box className="table-scroll"><Table>
            <TableHead><TableRow><TableCell>Invoice</TableCell><TableCell>Shipment</TableCell><TableCell>Invoice date</TableCell><TableCell>Total amount</TableCell><TableCell>Payment status</TableCell><TableCell>Download</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>{filteredInvoices.map((item) => <TableRow key={item.id} hover className="clickable-row" tabIndex={0} aria-label={`Open invoice ${item.invoiceNumber}`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onNavigate(`invoice:${item.id}`) }} onClick={() => onNavigate(`invoice:${item.id}`)}>
              <TableCell><Typography sx={{ fontWeight: 700 }} variant="body2">{item.invoiceNumber}</Typography></TableCell>
              <TableCell>{item.shipmentNumber}</TableCell><TableCell>{formatDate(item.invoiceDate)}</TableCell><TableCell><Typography sx={{ fontWeight: 650 }}>{formatCurrency(item.totalAmount, item.currencyCode)}</Typography></TableCell>
              <TableCell><StatusChip status={item.paymentStatus} /></TableCell>
              <TableCell><IconButton aria-label={`Download ${item.invoiceNumber} PDF`} size="small" disabled={downloadingId === item.id} onClick={(event) => { event.stopPropagation(); void downloadPdf(item) }}><DownloadRoundedIcon fontSize="small" /></IconButton></TableCell>
              <TableCell><IconButton aria-label={`Open ${item.invoiceNumber}`} size="small" onClick={() => onNavigate(`invoice:${item.id}`)}><ArrowForwardRoundedIcon fontSize="small" /></IconButton></TableCell>
            </TableRow>)}</TableBody>
          </Table></Box>
        )}
      </Card>
      <Dialog open={createOpen} onClose={() => !saving && setCreateOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={createInvoice}><DialogTitle>Create invoice</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          {availableShipments.length ? <TextField required select fullWidth label="Shipment" value={form.shipmentId || ''} onChange={(event) => setForm((current) => ({ ...current, shipmentId: Number(event.target.value) }))}>
            {availableShipments.map((shipment) => <MenuItem key={shipment.id} value={shipment.id}>{shipment.shipmentNumber} · {shipment.customerName}</MenuItem>)}
          </TextField> : <Alert severity="info">No uninvoiced shipments are available on this page. Browse another page or create a shipment first.</Alert>}
          {shipmentOptionTotalPages > 1 && <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Button disabled={shipmentOptionPage === 0} onClick={() => void loadShipmentOptions(shipmentOptionPage - 1)}>Previous page</Button>
            <Typography variant="caption" color="text.secondary">Page {shipmentOptionPage + 1} of {shipmentOptionTotalPages}</Typography>
            <Button disabled={shipmentOptionPage + 1 >= shipmentOptionTotalPages} onClick={() => void loadShipmentOptions(shipmentOptionPage + 1)}>Next page</Button>
          </Stack>}
          <TextField required type="date" fullWidth label="Invoice date" slotProps={{ inputLabel: { shrink: true } }} value={form.invoiceDate} onChange={(event) => setForm((current) => ({ ...current, invoiceDate: event.target.value }))} />
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}><TextField required type="number" slotProps={{ htmlInput: { min: 0.01, step: '0.01' } }} fullWidth label="Amount" value={form.amount || ''} onChange={(event) => setForm((current) => ({ ...current, amount: Number(event.target.value) }))} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField select fullWidth label="Tax input" value={taxMode} onChange={(event) => setTaxMode(event.target.value as 'amount' | 'rate')}>
              <MenuItem value="amount">Fixed amount</MenuItem><MenuItem value="rate">Percentage</MenuItem>
            </TextField></Grid>
            <Grid size={{ xs: 12 }}><TextField required type="number" slotProps={{ htmlInput: { min: 0, max: taxMode === 'rate' ? 100 : undefined, step: '0.01' } }} fullWidth label={taxMode === 'rate' ? 'Tax rate (%)' : 'Tax amount'} value={form.tax ?? ''} onChange={(event) => setForm((current) => ({ ...current, tax: Number(event.target.value) }))} /></Grid>
          </Grid>
          <TextField fullWidth label="Currency code (optional)" placeholder="INR" slotProps={{ htmlInput: { maxLength: 3, pattern: '[A-Za-z]{3}' } }} helperText="Use a 3-letter ISO currency code, or leave blank for the company default." value={form.currencyCode ?? ''} onChange={(event) => setForm((current) => ({ ...current, currencyCode: event.target.value.toUpperCase() || undefined }))} />
          <TextField fullWidth type="date" label="Due date (optional)" slotProps={{ inputLabel: { shrink: true } }} helperText="Set a due date or payment terms, not both." value={form.dueDate ?? ''} onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value || undefined, paymentTermsDays: event.target.value ? undefined : current.paymentTermsDays }))} />
          <TextField fullWidth type="number" label="Payment terms in days (optional)" slotProps={{ htmlInput: { min: 0, max: 365, step: 1 } }} helperText="Set payment terms or a due date, not both. Leave blank for the company default." value={form.paymentTermsDays ?? ''} onChange={(event) => setForm((current) => ({ ...current, paymentTermsDays: event.target.value === '' ? undefined : Number(event.target.value), dueDate: event.target.value ? undefined : current.dueDate }))} />
          {error && <Alert severity="error">{error}</Alert>}
          <Typography variant="caption" color="text.secondary">Invoice number, total, and pending payment status are generated by the backend.</Typography>
        </Stack></DialogContent><DialogActions><Button onClick={() => setCreateOpen(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving || !form.shipmentId || availableShipments.length === 0}>{saving ? 'Creating…' : 'Create invoice'}</Button></DialogActions></Box>
      </Dialog>
      <Dialog open={paymentOpen} onClose={() => !saving && setPaymentOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={(event) => void recordPayment(event)}>
          <DialogTitle>Record invoice payment</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <Alert severity="info">Outstanding balance: {invoice ? formatCurrency(invoice.balanceDue, invoice.currencyCode) : '—'}</Alert>
              <TextField required fullWidth type="number" label="Payment amount" slotProps={{ htmlInput: { min: 0.01, max: invoice?.balanceDue, step: '0.01' } }} value={paymentForm.amount || ''} onChange={(event) => setPaymentForm((current) => ({ ...current, amount: Number(event.target.value) }))} />
              <TextField required fullWidth type="date" label="Payment date" slotProps={{ inputLabel: { shrink: true } }} value={paymentForm.paymentDate} onChange={(event) => setPaymentForm((current) => ({ ...current, paymentDate: event.target.value }))} />
              <TextField required select fullWidth label="Payment method" value={paymentForm.paymentMethod} onChange={(event) => setPaymentForm((current) => ({ ...current, paymentMethod: event.target.value as PaymentMethod }))}>
                {(['CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'OTHER', 'MANUAL'] as PaymentMethod[]).map((method) => <MenuItem key={method} value={method}>{method.replaceAll('_', ' ')}</MenuItem>)}
              </TextField>
              <TextField fullWidth label="Reference (optional)" slotProps={{ htmlInput: { maxLength: 255 } }} value={paymentForm.reference} onChange={(event) => setPaymentForm((current) => ({ ...current, reference: event.target.value }))} />
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions><Button onClick={() => setPaymentOpen(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving || !paymentForm.amount || paymentForm.amount > (invoice?.balanceDue ?? 0)}>{saving ? 'Recording…' : 'Record payment'}</Button></DialogActions>
        </Box>
      </Dialog>
    </Box>
  )
}

function InvoiceValue({ label, value }: { label: string; value: string }) {
  return <Grid size={{ xs: 6 }}><Typography className="eyebrow">{label}</Typography><Typography sx={{ mt: 0.4, fontWeight: 600 }}>{value}</Typography></Grid>
}
