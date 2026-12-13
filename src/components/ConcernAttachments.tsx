import { useState, type ChangeEvent } from 'react'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { api, ApiError } from '../api'
import type { Concern, ConcernAttachment } from '../types'
import { formatDateTime } from '../utils'

type Props = {
  concern: Concern
  audience: 'customer' | 'company'
  token: string
  onAdded: (attachment: ConcernAttachment) => void
}

const MAX_PER_SIDE = 5

export default function ConcernAttachments({ concern, audience, token, onAdded }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ownType = audience === 'customer' ? 'CUSTOMER' : 'COMPANY'
  const canAdd = concern.status !== 'CLOSED'
    && concern.attachments.filter((item) => item.uploadedByType === ownType).length < MAX_PER_SIDE

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const send = audience === 'customer' ? api.customerUploadConcernAttachment : api.uploadConcernAttachment
      onAdded(await send(concern.id, file, token))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to upload this file.')
    } finally {
      setBusy(false)
    }
  }

  async function download(attachment: ConcernAttachment) {
    setError('')
    try {
      const fetchFile = audience === 'customer' ? api.customerDownloadConcernAttachment : api.downloadConcernAttachment
      const url = URL.createObjectURL(await fetchFile(concern.id, attachment.id, token))
      const link = document.createElement('a')
      link.href = url
      link.download = attachment.originalFileName
      link.click()
      URL.revokeObjectURL(url)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to download this file.')
    }
  }

  return (
    <Box>
      <Typography variant="h6">Attachments</Typography>
      {concern.attachments.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>No files attached.</Typography>
      )}
      <Stack spacing={0.5} sx={{ mt: 1, alignItems: 'flex-start' }}>
        {concern.attachments.map((attachment) => (
          <Box key={attachment.id}>
            <Button size="small" onClick={() => void download(attachment)}>{attachment.originalFileName}</Button>
            <Typography variant="caption" color="text.secondary">
              {attachment.uploadedByType === ownType ? 'You' : attachment.uploadedByType === 'CUSTOMER' ? 'Customer' : 'Company'} · {formatDateTime(attachment.uploadedAt)}
            </Typography>
          </Box>
        ))}
      </Stack>
      {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
      {canAdd && (
        <Button component="label" variant="outlined" size="small" disabled={busy} sx={{ mt: 1.5 }}>
          {busy ? 'Uploading…' : 'Attach file (JPG, PNG, PDF up to 10 MB)'}
          <input hidden type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={(event) => void upload(event)} />
        </Button>
      )}
    </Box>
  )
}
