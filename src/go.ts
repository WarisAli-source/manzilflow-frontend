export type GoStatus = 'REQUESTED' | 'ASSIGNED' | 'PICKED_UP' | 'DELIVERED' | 'CANCELLED'

export interface GoOrder {
  id: number
  status: GoStatus
  vehicleType: string
  pickupAddress: string
  pickupLat: number
  pickupLng: number
  dropAddress: string
  dropLat: number
  dropLng: number
  stops?: { address: string; latitude: number; longitude: number }[]
  itemDescription?: string | null
  receiverName: string
  receiverPhone: string
  distanceKm: number
  fare: number
  paymentMode: string
  deliveryCode?: string | null
  customerPhone: string
  /** Present once the backend ships it; older payloads omit it. */
  driverId?: number | null
  driverName?: string | null
  driverPhone?: string | null
  driverLat?: number | null
  driverLng?: number | null
  driverLocationAt?: string | null
  createdAt: string
  assignedAt?: string | null
  pickedUpAt?: string | null
  deliveredAt?: string | null
  cancelReason?: string | null
  rating?: number | null
}

/** An open request in the driver bucket: GET /go/driver/available. */
export interface AvailableJob {
  id: number
  vehicleType: string
  pickupAddress: string
  pickupLat: number
  pickupLng: number
  dropAddress: string
  dropLat: number
  dropLng: number
  itemDescription?: string | null
  distanceKm: number
  fare: number
  /** What the driver keeps after commission. */
  youEarn: number
  /** Straight-line km from the driver's last known location to pickup, if known. */
  pickupDistanceKm?: number | null
  paymentMode: string
  createdAt: string
}

export interface GoQuoteLine { vehicleType: string; distanceKm: number; fare: number }
export interface GoFare { vehicleType: string; baseFare: number; perKm: number; minFare: number; commissionPct: number }
export interface GoDriverOption {
  id: number
  name: string
  phoneNumber: string
  company: string
  /** Optional until the backend ships them; render only when present. */
  online?: boolean
  busy?: boolean
  vehicleType?: string | null
  latitude?: number | null
  longitude?: number | null
  locationAt?: string | null
}

export const goStatusLabels: Record<GoStatus, string> = {
  REQUESTED: 'Finding a driver',
  ASSIGNED: 'Driver on the way to pickup',
  PICKED_UP: 'On the way to drop',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

export const goVehicleLabels: Record<string, string> = { BIKE: 'Bike', AUTO: 'Auto', MINI_TRUCK: 'Mini truck' }
export const money = (value: number) => `₹${Number(value).toFixed(0)}`
