export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(parsed)
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(parsed)
}

export function isLocationStale(value: string | null | undefined, maxAgeMs = 5 * 60 * 1000): boolean {
  if (!value) return true
  const recordedAt = new Date(value).getTime()
  return Number.isNaN(recordedAt) || Date.now() - recordedAt > maxAgeMs
}

export function formatCurrency(value: number | null | undefined, currency = 'INR'): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value ?? 0)
}

export function initials(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase()
}

/** Drivers who sign in by phone get a placeholder address that should never be shown. */
export function displayEmail(email: string): string {
  return email.endsWith('@drivers.invalid') ? 'Signs in with phone' : email
}
