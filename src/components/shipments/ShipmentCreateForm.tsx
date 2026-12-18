import type { FormEvent } from 'react'
import { Alert, Box, Button, Card, CardContent, Grid, TextField, Typography } from '@mui/material'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import { ErrorState, PageHeader } from '../common'
import type { ShipmentInput } from '../../types'

type Props = {
  form: ShipmentInput
  saving: boolean
  error: string
  onChange: (update: Partial<ShipmentInput>) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onCancel: () => void
}

export default function ShipmentCreateForm({ form, saving, error, onChange, onSubmit, onCancel }: Props) {
  return (
    <Box>
      <Button className="back-button" startIcon={<ArrowBackRoundedIcon />} onClick={onCancel}>Back to shipments</Button>
      <PageHeader eyebrow="SHIPMENT MANAGEMENT" title="Create shipment" description="Capture the delivery details to get this shipment moving." />
      {error && <Box sx={{ mb: 2 }}><ErrorState message={error} /></Box>}
      <Card className="content-card form-card">
        <CardContent>
          <Box component="form" onSubmit={onSubmit}>
            <Typography className="form-section-label">CUSTOMER DETAILS</Typography>
            <Grid container spacing={2.2}>
              <Grid size={{ xs: 12, sm: 6 }}><TextField required fullWidth label="Customer name" value={form.customerName} onChange={(event) => onChange({ customerName: event.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField required fullWidth type="tel" label="Receiver phone (E.164)" placeholder="+919876543210" autoComplete="tel" helperText="Include + and the country calling code; e.g. +919876543210." value={form.customerPhone} onChange={(event) => onChange({ customerPhone: event.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField required fullWidth multiline minRows={2} label="Pickup address" value={form.pickupAddress} onChange={(event) => onChange({ pickupAddress: event.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField required fullWidth multiline minRows={2} label="Delivery address" value={form.deliveryAddress} onChange={(event) => onChange({ deliveryAddress: event.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField required fullWidth type="number" label="Weight" slotProps={{ htmlInput: { min: 0.01, step: 'any' } }} value={form.weight || ''} onChange={(event) => onChange({ weight: Number(event.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField required fullWidth type="date" label="Estimated delivery" slotProps={{ inputLabel: { shrink: true } }} value={form.estimatedDeliveryDate} onChange={(event) => onChange({ estimatedDeliveryDate: event.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField fullWidth label="Shipment description" value={form.description} onChange={(event) => onChange({ description: event.target.value })} /></Grid>
              <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={2} label="Internal remarks (optional)" value={form.remarks} onChange={(event) => onChange({ remarks: event.target.value })} /></Grid>
            </Grid>
            <Box className="form-actions"><Button onClick={onCancel}>Cancel</Button><Button type="submit" variant="contained" disabled={saving}>{saving ? 'Creating…' : 'Create shipment'}</Button></Box>
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          </Box>
        </CardContent>
      </Card>
    </Box>
  )
}
