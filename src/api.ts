import type {
  AdminMetrics,
  AssignmentInput,
  AssignCustomerReturnInput,
  AuthUser,
  Concern,
  ConcernAttachment,
  ConcernStatus,
  Company,
  CompanyUpdate,
  CustomerAuthUser,
  CustomerReturn,
  CustomerReturnInput,
  CustomerReturnLocation,
  CustomerReturnLocationInput,
  CustomerReturnStatus,
  UpdateCustomerReturnDriverStatusInput,
  CustomerShipmentInvitationEvent,
  CustomerLoginChallenge,
  CustomerLoginInput,
  CustomerPasswordResetInput,
  CustomerPhoneCodeInput,
  CustomerRegisterInput,
  CustomerShipment,
  CustomerVerificationPending,
  CreateConcernInput,
  DeliveryExceptionInput,
  DispatchAvailability,
  DispatchMapResponse,
  DispatcherMetrics,
  DriverLocation,
  DriverLocationInput,
  DocumentType,
  Driver,
  DriverInput,
  Invoice,
  InvoiceAuditHistory,
  InvoiceInput,
  PaymentReceipt,
  InAppNotification,
  InboundReceipt,
  InboundReceiptInput,
  LoginRequest,
  LoginChallenge,
  MarkAllNotificationsReadResult,
  PaymentStatus,
  PlatformCompany,
  PlatformCompanyDetail,
  PlatformEntity,
  PlatformSession,
  ProofOfDelivery,
  ProofOfDeliveryInput,
  RecordPaymentInput,
  RegisterRequest,
  ShipmentAssignmentHistory,
  ShipmentInvitation,
  ShipmentPage,
  Shipment,
  ShipmentDocument,
  ShipmentInput,
  StatusInput,
  TrackingInfo,
  UnreadNotificationCount,
  UpdateCustomerReturnInput,
  UpdateShipmentCustomerContactInput,
  User,
  UserInput,
  Vehicle,
  VehicleInput,
  UpdateConcernInput,
  VerifyLoginInput,
} from './types'

import { DEMO_TOKEN, demoResponse } from './demo'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? '' : 'http://localhost:8080')
).replace(/\/$/, '')
const API_PREFIX = '/api/v1'

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function demo<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  try {
    return demoResponse(path, method, body) as T
  } catch (caught) {
    throw new ApiError((caught as Error).message, 403)
  }
}

let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  if (token === DEMO_TOKEN) {
    let parsedBody: unknown
    if (typeof options.body === 'string') {
      try { parsedBody = JSON.parse(options.body) } catch { parsedBody = undefined }
    }
    return demo<T>(path, options.method, parsedBody)
  }
  const headers = new Headers(options.headers)
  if (!(options.body instanceof FormData) && options.body !== undefined) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${API_PREFIX}${path}`, { ...options, headers })
  } catch {
    throw new ApiError('Unable to reach the API. Check that it is running and, for cross-origin requests, that backend CORS allows this frontend origin.', 0)
  }

  if (response.status === 401 && token) unauthorizedHandler?.()
  if (!response.ok) {
    let message = `Request failed (${response.status}). Please try again.`
    try {
      const payload: unknown = await response.json()
      if (typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'string') {
        message = payload.error
      } else if (typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string') {
        message = payload.message
      }
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new ApiError(message, response.status)
  }
  if ([204, 205].includes(response.status)) return undefined as T
  if (response.status === 202) {
    const body = await response.text()
    return body ? JSON.parse(body) as T : undefined as T
  }
  return response.json() as Promise<T>
}

async function requestFile(path: string, token: string): Promise<Blob> {
  if (token === DEMO_TOKEN) throw new ApiError('File downloads are not part of the demo.', 403)
  const headers = new Headers({ Authorization: `Bearer ${token}` })
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${API_PREFIX}${path}`, { headers })
  } catch {
    throw new ApiError('Unable to reach the API. Check that it is running and, for cross-origin requests, that backend CORS allows this frontend origin.', 0)
  }
  if (response.status === 401) unauthorizedHandler?.()
  if (!response.ok) throw new ApiError(`Unable to download the file (${response.status}).`, response.status)
  return response.blob()
}

function fileBody(file: File): FormData {
  const body = new FormData()
  body.set('file', file)
  return body
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value)
}

export const api = {
  login: (body: LoginRequest) =>
    request<LoginChallenge>('/auth/login', { method: 'POST', body: jsonBody(body) }),
  verifyLogin: (body: VerifyLoginInput) =>
    request<AuthUser>('/auth/verify-login', { method: 'POST', body: jsonBody(body) }),
  register: (body: RegisterRequest) =>
    request<AuthUser>('/auth/register', { method: 'POST', body: jsonBody(body) }),
  logout: (token: string) => request<void>('/auth/logout', { method: 'POST' }, token),
  driverRequestCode: (phoneNumber: string) =>
    request<void>('/auth/driver/request-otp', { method: 'POST', body: jsonBody({ phoneNumber }) }),
  driverVerify: (phoneNumber: string, code: string) =>
    request<AuthUser>('/auth/driver/verify', { method: 'POST', body: jsonBody({ phoneNumber, code }) }),
  raw: <T>(method: string, path: string, body: unknown, token: string) =>
    request<T>(path, { method, body: body === undefined ? undefined : jsonBody(body) }, token),
  blob: (path: string, token: string) => requestFile(path, token),
  exportCsv: (kind: string, token: string) => requestFile(`/export/${kind}`, token),
  importCsv: (kind: string, file: File, token: string) =>
    request<{ imported: number; errors: string[] }>(`/import/${kind}`, { method: 'POST', body: fileBody(file) }, token),
  uploadLogo: (file: File, token: string) => request<unknown>('/company/logo', { method: 'POST', body: fileBody(file) }, token),
  invoicePdf: (id: number, token: string) => requestFile(`/invoices/${id}/pdf`, token),
  platformRequestCode: (phoneNumber: string) =>
    request<void>('/platform/auth/request-otp', { method: 'POST', body: jsonBody({ phoneNumber }) }),
  platformVerify: (phoneNumber: string, code: string) =>
    request<PlatformSession>('/platform/auth/verify', { method: 'POST', body: jsonBody({ phoneNumber, code }) }),
  platformCompanies: (token: string) => request<PlatformCompany[]>('/platform/companies', {}, token),
  platformCompany: (id: number, token: string) => request<PlatformCompanyDetail>(`/platform/companies/${id}`, {}, token),
  platformCreateCompany: (body: RegisterRequest, token: string) =>
    request<PlatformCompany>('/platform/companies', { method: 'POST', body: jsonBody(body) }, token),
  platformSetStatus: (companyId: number, entity: PlatformEntity | null, id: number, active: boolean, token: string) =>
    request<unknown>(
      entity ? `/platform/companies/${companyId}/${entity}/${id}/status` : `/platform/companies/${companyId}/status`,
      { method: 'PATCH', body: jsonBody({ active }) }, token),
  platformOpenSession: (companyId: number, token: string) =>
    request<AuthUser>(`/platform/companies/${companyId}/session`, { method: 'POST' }, token),
  platformReturnStep: (id: number, body: UpdateCustomerReturnDriverStatusInput, token: string) =>
    request<CustomerReturn>(`/returns/${id}/driver-status`, { method: 'PATCH', body: jsonBody(body) }, token),
  company: (token: string) => request<Company>('/company', {}, token),
  updateCompany: (body: CompanyUpdate, token: string) =>
    request<Company>('/company', { method: 'PUT', body: jsonBody(body) }, token),
  users: (token: string) => request<User[]>('/users', {}, token),
  createUser: (body: UserInput, token: string) =>
    request<User>('/users', { method: 'POST', body: jsonBody(body) }, token),
  updateUser: (id: number, body: UserInput, token: string) =>
    request<User>(`/users/${id}`, { method: 'PUT', body: jsonBody(body) }, token),
  disableUser: (id: number, token: string) =>
    request<void>(`/users/${id}`, { method: 'DELETE' }, token),
  drivers: (token: string) => request<Driver[]>('/drivers', {}, token),
  driver: (id: number, token: string) => request<Driver>(`/drivers/${id}`, {}, token),
  createDriver: (body: DriverInput, token: string) =>
    request<Driver>('/drivers', { method: 'POST', body: jsonBody(body) }, token),
  updateDriver: (id: number, body: DriverInput, token: string) =>
    request<Driver>(`/drivers/${id}`, { method: 'PUT', body: jsonBody(body) }, token),
  deactivateDriver: (id: number, token: string) =>
    request<void>(`/drivers/${id}`, { method: 'DELETE' }, token),
  vehicles: (token: string) => request<Vehicle[]>('/vehicles', {}, token),
  vehicle: (id: number, token: string) => request<Vehicle>(`/vehicles/${id}`, {}, token),
  createVehicle: (body: VehicleInput, token: string) =>
    request<Vehicle>('/vehicles', { method: 'POST', body: jsonBody(body) }, token),
  updateVehicle: (id: number, body: VehicleInput, token: string) =>
    request<Vehicle>(`/vehicles/${id}`, { method: 'PUT', body: jsonBody(body) }, token),
  deactivateVehicle: (id: number, token: string) =>
    request<void>(`/vehicles/${id}`, { method: 'DELETE' }, token),
  shipments: (token: string, page = 0, size = 20) =>
    request<ShipmentPage>(`/shipments?page=${page}&size=${size}`, {}, token),
  shipment: (id: number, token: string) => request<Shipment>(`/shipments/${id}`, {}, token),
  createShipment: (body: ShipmentInput, token: string) =>
    request<Shipment>('/shipments', { method: 'POST', body: jsonBody(body) }, token),
  assignShipment: (id: number, body: AssignmentInput, token: string) =>
    request<Shipment>(`/shipments/${id}/assignment`, { method: 'POST', body: jsonBody(body) }, token),
  updateShipmentStatus: (id: number, body: StatusInput, token: string) =>
    request<Shipment>(`/shipments/${id}/status`, { method: 'PATCH', body: jsonBody(body) }, token),
  shipmentAssignmentHistory: (id: number, token: string) =>
    request<ShipmentAssignmentHistory[]>(`/shipments/${id}/assignment-history`, {}, token),
  dispatchAvailability: (token: string) =>
    request<DispatchAvailability>('/dispatch/availability', {}, token),
  dispatchMap: (token: string) =>
    request<DispatchMapResponse>('/dispatch/map', {}, token),
  inviteShipmentCustomer: (id: number, token: string) =>
    request<ShipmentInvitation>(`/shipments/${id}/customer-invitation`, { method: 'POST' }, token),
  shipmentInvitationLogs: (id: number, token: string) =>
    request<CustomerShipmentInvitationEvent[]>(`/shipments/${id}/customer-invitation/logs`, {}, token),
  updateShipmentCustomerContact: (id: number, body: UpdateShipmentCustomerContactInput, token: string) =>
    request<void>(`/shipments/${id}/customer-contact`, { method: 'PATCH', body: jsonBody(body) }, token),
  deliveryException: (id: number, body: DeliveryExceptionInput, token: string) =>
    request<Shipment>(`/shipments/${id}/delivery-exceptions`, { method: 'POST', body: jsonBody(body) }, token),
  tracking: (shipmentNumber: string) =>
    request<TrackingInfo>(`/tracking/${encodeURIComponent(shipmentNumber)}`),
  // Driver positions need a signed-in company user; the public lookup never includes them.
  staffTracking: async (shipmentNumber: string, token: string): Promise<TrackingInfo> => {
    const path = `/tracking/${encodeURIComponent(shipmentNumber)}`
    const [info, locations] = await Promise.all([
      request<TrackingInfo>(path),
      request<DriverLocation[]>(`${path}/locations`, {}, token),
    ])
    return { ...info, latestLocation: locations[0] ?? null, locationHistory: locations }
  },
  updateTrackingLocation: (body: DriverLocationInput, token: string) =>
    request<DriverLocation>('/tracking/locations', { method: 'POST', body: jsonBody(body) }, token),
  documents: (shipmentId: number, token: string) =>
    request<ShipmentDocument[]>(`/shipments/${shipmentId}/documents`, {}, token),
  proofOfDelivery: (shipmentId: number, token: string) =>
    request<ProofOfDelivery>(`/shipments/${shipmentId}/proof-of-delivery`, {}, token),
  createProofOfDelivery: (shipmentId: number, body: ProofOfDeliveryInput, token: string) =>
    request<ProofOfDelivery>(`/shipments/${shipmentId}/proof-of-delivery`, { method: 'POST', body: jsonBody(body) }, token),
  uploadDocument: (shipmentId: number, type: DocumentType, file: File, token: string) => {
    const body = new FormData()
    body.set('documentType', type)
    body.set('file', file)
    return request<ShipmentDocument>(`/shipments/${shipmentId}/documents`, { method: 'POST', body }, token)
  },
  downloadDocument: (id: number, token: string) =>
    requestFile(`/documents/${id}/download`, token),
  deleteDocument: (id: number, token: string) =>
    request<void>(`/documents/${id}`, { method: 'DELETE' }, token),
  invoices: (token: string) => request<Invoice[]>('/invoices', {}, token),
  invoice: (id: number, token: string) => request<Invoice>(`/invoices/${id}`, {}, token),
  createInvoice: (body: InvoiceInput, token: string) =>
    request<Invoice>('/invoices', { method: 'POST', body: jsonBody(body) }, token),
  updatePaymentStatus: (id: number, paymentStatus: PaymentStatus, token: string) =>
    request<Invoice>(`/invoices/${id}/payment-status`, { method: 'PATCH', body: jsonBody({ status: paymentStatus }) }, token),
  invoicePayments: (id: number, token: string) =>
    request<PaymentReceipt[]>(`/invoices/${id}/payments`, {}, token),
  recordInvoicePayment: (id: number, body: RecordPaymentInput, token: string) =>
    request<PaymentReceipt>(`/invoices/${id}/payments`, { method: 'POST', body: jsonBody(body) }, token),
  invoiceHistory: (id: number, token: string) =>
    request<InvoiceAuditHistory[]>(`/invoices/${id}/history`, {}, token),
  adminDashboard: (token: string) => request<AdminMetrics>('/dashboard/admin', {}, token),
  dispatcherDashboard: (token: string) => request<DispatcherMetrics>('/dashboard/dispatcher', {}, token),
  customerRegister: (body: CustomerRegisterInput) =>
    request<CustomerVerificationPending>('/customer/auth/register', { method: 'POST', body: jsonBody(body) }),
  customerLogin: (body: CustomerLoginInput) =>
    request<CustomerLoginChallenge>('/customer/auth/login', { method: 'POST', body: jsonBody(body) }),
  customerVerifyLogin: (body: CustomerPhoneCodeInput) =>
    request<CustomerAuthUser>('/customer/auth/verify-login', { method: 'POST', body: jsonBody(body) }),
  customerVerifyPhone: (body: CustomerPhoneCodeInput) =>
    request<CustomerAuthUser>('/customer/auth/verify-phone', { method: 'POST', body: jsonBody(body) }),
  customerResendVerification: (phoneNumber: string) =>
    request<void>('/customer/auth/resend-verification', { method: 'POST', body: jsonBody({ phoneNumber }) }),
  customerForgotPassword: (phoneNumber: string) =>
    request<{ message: string }>('/customer/auth/forgot-password', { method: 'POST', body: jsonBody({ phoneNumber }) }),
  customerResetPassword: (body: CustomerPasswordResetInput) =>
    request<void>('/customer/auth/reset-password', { method: 'POST', body: jsonBody(body) }),
  customerShipments: (token: string) =>
    request<CustomerShipment[]>('/customer/shipments', {}, token),
  customerShipment: (id: number, token: string) =>
    request<CustomerShipment>(`/customer/shipments/${id}`, {}, token),
  customerShipmentTracking: (id: number, token: string) =>
    request<TrackingInfo>(`/customer/shipments/${id}/tracking`, {}, token),
  requestCustomerReturn: (shipmentId: number, body: CustomerReturnInput, token: string) =>
    request<CustomerReturn>(`/customer/shipments/${shipmentId}/returns`, { method: 'POST', body: jsonBody(body) }, token),
  customerReturns: (token: string) =>
    request<CustomerReturn[]>('/customer/returns', {}, token),
  customerReturn: (id: number, token: string) =>
    request<CustomerReturn>(`/customer/returns/${id}`, {}, token),
  customerReturnLocations: (id: number, token: string) =>
    request<CustomerReturnLocation[]>(`/customer/returns/${id}/locations`, {}, token),
  linkCustomerShipment: (invitationToken: string, token: string) =>
    request<void>('/customer/shipments/link', { method: 'POST', body: jsonBody({ invitationToken }) }, token),
  resendCustomerDeliveryOtp: (id: number, token: string) =>
    request<void>(`/customer/shipments/${id}/delivery-otp/resend`, { method: 'POST' }, token),
  customerConcerns: (token: string) =>
    request<Concern[]>('/customer/concerns', {}, token),
  customerConcern: (id: number, token: string) =>
    request<Concern>(`/customer/concerns/${id}`, {}, token),
  createCustomerConcern: (shipmentId: number, body: CreateConcernInput, token: string) =>
    request<Concern>(`/customer/shipments/${shipmentId}/concerns`, { method: 'POST', body: jsonBody(body) }, token),
  companyConcerns: (token: string, status?: ConcernStatus) =>
    request<Concern[]>(`/concerns${status ? `?status=${status}` : ''}`, {}, token),
  updateConcern: (id: number, body: UpdateConcernInput, token: string) =>
    request<Concern>(`/concerns/${id}`, { method: 'PATCH', body: jsonBody(body) }, token),
  returns: (token: string, status?: CustomerReturnStatus) =>
    request<CustomerReturn[]>(`/returns${status ? `?status=${status}` : ''}`, {}, token),
  updateCustomerReturn: (id: number, body: UpdateCustomerReturnInput, token: string) =>
    request<CustomerReturn>(`/returns/${id}`, { method: 'PATCH', body: jsonBody(body) }, token),
  assignCustomerReturn: (id: number, body: AssignCustomerReturnInput, token: string) =>
    request<CustomerReturn>(`/returns/${id}/assignment`, { method: 'POST', body: jsonBody(body) }, token),
  returnLocations: (id: number, token: string) =>
    request<CustomerReturnLocation[]>(`/returns/${id}/locations`, {}, token),
  driverReturns: (token: string) =>
    request<CustomerReturn[]>('/driver/returns', {}, token),
  updateDriverReturnStatus: (id: number, body: UpdateCustomerReturnDriverStatusInput, token: string) =>
    request<CustomerReturn>(`/driver/returns/${id}/status`, { method: 'PATCH', body: jsonBody(body) }, token),
  updateDriverReturnLocation: (id: number, body: CustomerReturnLocationInput, token: string) =>
    request<CustomerReturnLocation>(`/driver/returns/${id}/locations`, { method: 'POST', body: jsonBody(body) }, token),
  notifications: (token: string) =>
    request<InAppNotification[]>('/notifications', {}, token),
  unreadNotificationCount: (token: string) =>
    request<UnreadNotificationCount>('/notifications/unread-count', {}, token),
  markNotificationRead: (id: number, token: string) =>
    request<InAppNotification>(`/notifications/${id}/read`, { method: 'PATCH' }, token),
  markAllNotificationsRead: (token: string) =>
    request<MarkAllNotificationsReadResult>('/notifications/read-all', { method: 'POST' }, token),
  customerUploadConcernAttachment: (concernId: number, file: File, token: string) =>
    request<ConcernAttachment>(`/customer/concerns/${concernId}/attachments`, { method: 'POST', body: fileBody(file) }, token),
  customerDownloadConcernAttachment: (concernId: number, attachmentId: number, token: string) =>
    requestFile(`/customer/concerns/${concernId}/attachments/${attachmentId}/download`, token),
  uploadConcernAttachment: (concernId: number, file: File, token: string) =>
    request<ConcernAttachment>(`/concerns/${concernId}/attachments`, { method: 'POST', body: fileBody(file) }, token),
  downloadConcernAttachment: (concernId: number, attachmentId: number, token: string) =>
    requestFile(`/concerns/${concernId}/attachments/${attachmentId}/download`, token),
  inboundReceipts: (token: string) => request<InboundReceipt[]>('/inbound-receipts', {}, token),
  createInboundReceipt: (body: InboundReceiptInput, token: string) =>
    request<InboundReceipt>('/inbound-receipts', { method: 'POST', body: jsonBody(body) }, token),
}
