export type Role = 'COMPANY_ADMIN' | 'DISPATCHER' | 'DRIVER'
export type CustomerRole = 'CUSTOMER'

export interface CustomerAuthUser {
  accessToken: string
  phoneNumber: string
  role: CustomerRole
}

export interface CustomerLoginChallenge {
  phoneNumber: string
  expiresAt: string
}

export interface AuthUser {
  accessToken: string
  companyId: number
  email: string
  firstName: string
  lastName: string
  role: Role
  mustChangePassword?: boolean
  /** True when the platform super admin is working inside this company. */
  platformOperator?: boolean
}

export interface PlatformSession {
  accessToken: string
  phoneNumber: string
  role: 'SUPER_ADMIN'
}

export interface PlatformCompany {
  id: number
  name: string
  email: string
  phone: string
  gstNumber: string | null
  address: string
  active: boolean
  createdAt: string
}

export interface PlatformCompanyDetail {
  company: PlatformCompany
  users: User[]
  drivers: Driver[]
  vehicles: Vehicle[]
}

export type PlatformEntity = 'users' | 'drivers' | 'vehicles'

export interface LoginChallenge {
  username: string
  role: string
  expiresAt: string
}

export interface VerifyLoginInput {
  email: string
  code: string
}

export interface InAppNotification {
  id: number
  title: string
  message: string
  relatedType: string | null
  relatedId: number | null
  createdAt: string
  readAt: string | null
}

export interface UnreadNotificationCount {
  unreadCount: number
}

export interface MarkAllNotificationsReadResult {
  updatedCount: number
}

export interface Company {
  id: number
  name: string
  email: string
  phone: string
  gstNumber: string | null
  address: string
  active: boolean
}

export interface User {
  id: number
  firstName: string
  lastName: string
  email: string
  role: Role
  driverId: number | null
  enabled: boolean
}

export interface Driver {
  id: number
  driverCode: string
  firstName: string
  lastName: string
  phoneNumber: string
  licenseNumber: string
  licenseExpiryDate: string
  active: boolean
}

export interface Vehicle {
  id: number
  vehicleNumber: string
  vehicleType: string
  capacity: number
  registrationNumber: string
  insuranceExpiryDate: string
  active: boolean
}

export type ShipmentStatus =
  | 'CREATED'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'

export interface ShipmentTimelineEntry {
  oldStatus: ShipmentStatus | null
  newStatus: ShipmentStatus
  remarks: string | null
  changedAt: string
}

export interface Shipment {
  id: number
  shipmentNumber: string
  customerName: string
  customerPhone: string
  pickupAddress: string
  deliveryAddress: string
  weight: number
  description: string
  estimatedDeliveryDate: string | null
  status: ShipmentStatus
  assignedDriverId: number | null
  assignedDriverName: string | null
  assignedVehicleId: number | null
  assignedVehicleNumber: string | null
  createdAt: string
  timeline: ShipmentTimelineEntry[]
}

export interface ShipmentPage {
  content: Shipment[]
  totalElements: number
  totalPages: number
  number: number
  size: number
  first: boolean
  last: boolean
}

export interface TrackingTimelineEntry {
  status: ShipmentStatus
  changedAt: string
}

export interface TrackingInfo {
  shipmentNumber: string
  currentStatus: ShipmentStatus
  pickupLocation: string
  deliveryLocation: string
  timeline: TrackingTimelineEntry[]
  latestLocation?: DriverLocation | null
  locationHistory?: DriverLocation[]
  companyName?: string
  brandColor?: string | null
}

export interface DriverLocation {
  latitude: number
  longitude: number
  accuracyMeters: number | null
  recordedAt: string
  estimatedArrivalAt: string | null
}

export interface DriverLocationInput {
  shipmentId: number
  latitude: number
  longitude: number
  accuracyMeters?: number
  estimatedArrivalAt?: string
}

export interface ShipmentAssignmentHistory {
  previousDriverId: number | null
  newDriverId: number | null
  previousVehicleId: number | null
  newVehicleId: number | null
  actorUserId: number
  changedAt: string
}

export interface AvailabilityItem {
  id: number
  name?: string
  vehicleNumber?: string
  available: boolean
  licenseExpiryDate?: string
  insuranceExpiryDate?: string
  expiryAlert: string | null
}

export interface DispatchAvailability {
  drivers: AvailabilityItem[]
  vehicles: AvailabilityItem[]
}

export interface DispatchMapShipment {
  shipmentId: number
  shipmentNumber: string
  status: ShipmentStatus
  pickupAddress: string
  deliveryAddress: string
  assignedDriverId: number | null
  assignedDriverName: string | null
  assignedVehicleNumber: string | null
  estimatedDeliveryDate: string | null
  delayed: boolean
  latestLocation: DriverLocation | null
}

export interface DispatchMapResponse {
  generatedAt: string
  shipments: DispatchMapShipment[]
}

export type DocumentType = 'PICKUP_PROOF' | 'DELIVERY_PROOF' | 'SIGNATURE' | 'INVOICE'

export interface ShipmentDocument {
  id: number
  shipmentId: number
  shipmentNumber: string
  documentType: DocumentType
  originalFileName: string
  contentType: string
  fileSize: number
  uploadedBy: string
  uploadedAt: string
}

export type PaymentStatus = 'PENDING' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE'

export interface Invoice {
  id: number
  invoiceNumber: string
  shipmentId: number
  shipmentNumber: string
  invoiceDate: string
  dueDate: string
  paymentTermsDays: number
  currencyCode: string
  amount: number
  tax: number
  taxRate: number
  totalAmount: number
  paidAmount: number
  balanceDue: number
  paymentStatus: PaymentStatus
  createdAt: string
}

export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'CHEQUE' | 'OTHER' | 'MANUAL'

export interface RecordPaymentInput {
  amount: number
  paymentDate: string
  paymentMethod: PaymentMethod
  reference?: string
}

export interface PaymentReceipt {
  id: number
  receiptNumber: string
  invoiceId: number
  invoiceNumber: string
  amount: number
  currencyCode: string
  paymentDate: string
  paymentMethod: PaymentMethod
  reference: string | null
  recordedByUserId: number
  recordedAt: string
}

export interface InvoiceAuditHistory {
  action: string
  oldStatus: string | null
  newStatus: string | null
  details: string | null
  actorUserId: number | null
  changedAt: string
}

export interface CustomerShipmentTimelineEntry {
  status: string
  occurredAt: string
}

export interface CustomerShipment {
  id: number
  shipmentNumber: string
  status: ShipmentStatus
  pickupAddress: string
  deliveryAddress: string
  estimatedDeliveryDate: string | null
  deliveryConfirmed: boolean
  deliveryOtp: string | null
  deliveryOtpExpiresAt: string | null
  timeline: CustomerShipmentTimelineEntry[]
}

export type ConcernCategory = 'DELIVERY_DELAY' | 'DAMAGE' | 'BILLING' | 'OTHER'
export type ConcernStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'
export type ConcernHistoryEventType =
  | 'CREATED'
  | 'STATUS_CHANGED'
  | 'RESPONSE_ADDED'
  | 'RESPONSE_UPDATED'
  | 'ASSIGNED'
  | 'STATUS_SNAPSHOT'
  | 'RESPONSE_SNAPSHOT'
export type ConcernHistoryActorType = 'CUSTOMER' | 'COMPANY'

export interface ConcernTimelineEntry {
  id: number
  eventType: ConcernHistoryEventType
  actorType: ConcernHistoryActorType
  oldStatus: ConcernStatus | null
  newStatus: ConcernStatus | null
  message: string | null
  occurredAt: string
}

export interface Concern {
  id: number
  shipmentId: number
  shipmentNumber: string
  category: ConcernCategory
  description: string
  status: ConcernStatus
  companyResponse: string | null
  createdAt: string
  updatedAt: string
  respondedAt: string | null
  timeline: ConcernTimelineEntry[]
  attachments: ConcernAttachment[]
}

export interface ConcernAttachment {
  id: number
  originalFileName: string
  contentType: string
  fileSize: number
  uploadedByType: ConcernHistoryActorType
  uploadedAt: string
}

export interface CreateConcernInput {
  category: ConcernCategory
  description: string
}

export interface UpdateConcernInput {
  status: ConcernStatus
  companyResponse?: string
}

export interface ProofOfDelivery {
  shipmentId: number
  deliveryDocumentId: number
  signatureDocumentId: number | null
  recipientName: string
  deliveredAt: string
  latitude: number | null
  longitude: number | null
  capturedByUserId: number
}

export interface ProofOfDeliveryInput {
  deliveryDocumentId: number
  signatureDocumentId?: number
  recipientName: string
  deliveredAt?: string
  latitude?: number
  longitude?: number
}

export interface DeliveryExceptionInput {
  reason: string
  remarks?: string
}

export interface CustomerRegisterInput {
  phoneNumber: string
  email?: string
  password: string
}

export interface CustomerLoginInput {
  phoneNumber: string
  password: string
}

export interface CustomerPhoneCodeInput {
  phoneNumber: string
  code: string
}

export interface CustomerPasswordResetInput {
  phoneNumber: string
  token: string
  newPassword: string
}

export interface CustomerVerificationPending {
  phoneNumber: string
  expiresAt: string
}

export interface ShipmentInvitation {
  linkedAutomatically: boolean
  expiresAt: string | null
}

export type CustomerReturnReason = 'DAMAGED' | 'DEFECTIVE' | 'OTHER'
export type CustomerReturnStatus =
  | 'REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'ASSIGNED_FOR_PICKUP'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'ARRIVED_AT_DISPATCHER'
  | 'RECEIVED'

export interface CustomerReturnLocation {
  latitude: number
  longitude: number
  accuracyMeters: number | null
  recordedAt: string
  estimatedArrivalAt: string | null
}

export interface CustomerReturnStatusHistory {
  oldStatus: CustomerReturnStatus | null
  newStatus: CustomerReturnStatus
  remarks: string | null
  actorName: string
  changedAt: string
}

export interface CustomerReturn {
  id: number
  shipmentId: number
  shipmentNumber: string
  customerName: string
  customerPhone: string
  returnPickupAddress: string
  reason: CustomerReturnReason
  description: string
  status: CustomerReturnStatus
  companyNote: string | null
  assignedDriverId: number | null
  assignedDriverName: string | null
  assignedVehicleId: number | null
  assignedVehicleNumber: string | null
  returnDestinationAddress: string | null
  createdAt: string
  updatedAt: string
  receivedAt: string | null
  latestLocation: CustomerReturnLocation | null
  timeline: CustomerReturnStatusHistory[]
}

export interface CustomerReturnInput {
  reason: CustomerReturnReason
  description: string
}

export interface UpdateCustomerReturnInput {
  status: CustomerReturnStatus
  companyNote?: string
}

export interface AssignCustomerReturnInput {
  driverId: number
  vehicleId: number
  returnDestinationAddress: string
}

export interface UpdateCustomerReturnDriverStatusInput {
  status: CustomerReturnStatus
  remarks?: string
}

export interface CustomerReturnLocationInput {
  latitude: number
  longitude: number
  accuracyMeters?: number
  estimatedArrivalAt?: string
}

export interface UpdateShipmentCustomerContactInput {
  customerPhone: string
}

export type CustomerShipmentInvitationEventType = 'ISSUED' | 'REVOKED' | 'LINKED' | 'AUTO_LINKED'

export interface CustomerShipmentInvitationEvent {
  id: number
  invitationId: number | null
  eventType: CustomerShipmentInvitationEventType
  actorUserId: number | null
  actorCustomerId: number | null
  detail: string | null
  occurredAt: string
}

export interface AdminMetrics {
  totalShipments: number
  activeShipments: number
  deliveredShipments: number
  cancelledShipments: number
  totalDrivers: number
  totalVehicles: number
  totalRevenue: number
  pendingPaymentAmount: number
  pendingPaymentCount: number
}

export interface DispatcherMetrics {
  todaysShipments: number
  assignedShipments: number
  inTransitShipments: number
  delayedDeliveries: number
}

export interface LoginRequest {
  email: string
  password: string
}

export interface RegisterRequest {
  companyName: string
  companyEmail: string
  companyPhone: string
  gstNumber: string
  address: string
  firstName: string
  lastName: string
  email: string
  password: string
}

export interface CompanyUpdate {
  companyName: string
  email: string
  phone: string
  gstNumber?: string
  address: string
}

export interface UserInput {
  firstName: string
  lastName: string
  email: string
  role: Role
  password?: string
  driverId?: number | null
}

export type DriverInput = Omit<Driver, 'id' | 'active'>
export type VehicleInput = Omit<Vehicle, 'id' | 'active'>

export interface ShipmentInput {
  customerName: string
  customerPhone: string
  pickupAddress: string
  deliveryAddress: string
  weight: number
  description: string
  remarks: string
  estimatedDeliveryDate: string
}

export interface AssignmentInput {
  driverId: number
  vehicleId: number
  remarks: string
}

export interface StatusInput {
  status: ShipmentStatus
  remarks?: string
  deliveryOtp?: string
}

export interface InvoiceInput {
  shipmentId: number
  invoiceDate: string
  amount: number
  tax?: number
  taxRate?: number
  currencyCode?: string
  dueDate?: string
  paymentTermsDays?: number
}

export type InboundItemCondition = 'GOOD' | 'DAMAGED' | 'DEFECTIVE'

export interface InboundReceiptInput {
  senderName: string
  senderPhone?: string
  trackingNumber?: string
  description: string
  itemCondition: InboundItemCondition
  notes?: string
}

export interface InboundReceipt {
  id: number
  senderName: string
  senderPhone: string | null
  trackingNumber: string | null
  description: string
  itemCondition: InboundItemCondition
  notes: string | null
  receivedByUserId: number
  receivedAt: string
}
