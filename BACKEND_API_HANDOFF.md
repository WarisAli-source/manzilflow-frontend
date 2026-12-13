# Backend API Handoff for Frontend Agent

Use this document with `RePRODUCT_REQUIREMENTS.md` to implement the Manzilflow
frontend. It describes the backend that exists now; do not assume endpoints or
fields beyond those listed here. The backend is a Spring Boot API. Frontend
stack requested by the product requirements: React, TypeScript, and Material UI.

## Local development

- API base URL: `http://localhost:8080`
- Swagger UI: `http://localhost:8080/swagger-ui/index.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`
- Start backend from the repository root with `./mvnw spring-boot:run`.
- The default local profile connects to PostgreSQL at `localhost:5432` using
  database, username, and password `manzilflow`.
- Frontend should read the API base URL from its own environment configuration,
  e.g. `VITE_API_BASE_URL`, rather than hard-coding it throughout components.

## API conventions

- API paths are prefixed with `/api/v1`.
- JSON request bodies use `Content-Type: application/json`.
- Authenticated requests use `Authorization: Bearer <accessToken>`.
- Dates are ISO-8601 strings (`YYYY-MM-DD`); timestamps are ISO-8601 instants.
- IDs are numeric database IDs. Use those IDs for update, assignment, and detail
  routes; shipment and invoice numbers are display/tracking identifiers.
- Collection routes currently return plain JSON arrays; pagination and filtering
  parameters are not implemented.
- `POST` creates resources and generally returns `201`; `DELETE` deactivations
  and logout return `204` with no body.

## Authentication and authorization

Public endpoints:

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `GET /api/v1/health`
- `GET /api/v1/tracking/{shipmentNumber}`

Registration creates a company and its first `COMPANY_ADMIN`. Login and
registration return an `accessToken`; send it as a Bearer token for protected
routes. The token expires after 24 hours by default. `POST /api/v1/auth/logout`
revokes the current token; clear it from frontend state after a successful
logout.

Roles:

- `COMPANY_ADMIN`: manage company, users, drivers, vehicles, invoices; manage
  and view shipments and dashboards.
- `DISPATCHER`: view company, drivers, vehicles, shipments, invoices, and
  dispatcher dashboard; create/assign shipments and update shipment statuses.
- `DRIVER`: view their assigned shipments, update their assigned shipment
  statuses, and upload pickup/delivery proof. The user account must be linked to
  an active driver using `driverId`.

The backend scopes business data to the authenticated user's company. The UI
should still hide actions the current role cannot perform; API authorization is
the enforcement layer.

## Implemented pages and API operations

### Authentication

- Register company: `POST /api/v1/auth/register`
- Login: `POST /api/v1/auth/login`
- Logout: `POST /api/v1/auth/logout`

Register body:

```json
{
  "companyName": "Test Logistics",
  "companyEmail": "office@testlogistics.com",
  "companyPhone": "555-0100",
  "gstNumber": "GST123",
  "address": "123 Main Street",
  "firstName": "Test",
  "lastName": "Admin",
  "email": "admin@testlogistics.com",
  "password": "password123"
}
```

Login body:

```json
{
  "email": "admin@testlogistics.com",
  "password": "password123"
}
```

Auth response shape:

```json
{
  "accessToken": "<jwt>",
  "companyId": 1,
  "email": "admin@testlogistics.com",
  "firstName": "Test",
  "lastName": "Admin",
  "role": "COMPANY_ADMIN"
}
```

Recommended frontend behavior: keep the token in application auth state, attach
it to API requests, handle `401` by clearing auth state and returning to login,
and do not treat client-side role checks as a security boundary.

### Company

- View: `GET /api/v1/company`
- Update: `PUT /api/v1/company` (`COMPANY_ADMIN`)

Company response fields: `id`, `name`, `email`, `phone`, `gstNumber`, `address`,
`active`. Update body fields: `companyName`, `email`, `phone`, `gstNumber`
(optional), `address`.

### Users

- List: `GET /api/v1/users`
- Create: `POST /api/v1/users`
- Update: `PUT /api/v1/users/{id}`
- Disable: `DELETE /api/v1/users/{id}`

All user routes require `COMPANY_ADMIN`. User response fields: `id`,
`firstName`, `lastName`, `email`, `role`, `driverId` (nullable), `enabled`.
Roles are `COMPANY_ADMIN`, `DISPATCHER`, and `DRIVER`. A `DRIVER` user must be
linked to an active driver by `driverId`; other roles should omit it or set it
to `null`. Password is required on create and optional on update.

### Drivers

- List: `GET /api/v1/drivers` (`COMPANY_ADMIN`, `DISPATCHER`)
- Detail: `GET /api/v1/drivers/{id}` (`COMPANY_ADMIN`, `DISPATCHER`)
- Create: `POST /api/v1/drivers` (`COMPANY_ADMIN`)
- Update: `PUT /api/v1/drivers/{id}` (`COMPANY_ADMIN`)
- Deactivate: `DELETE /api/v1/drivers/{id}` (`COMPANY_ADMIN`)

Driver fields: `id`, `driverCode`, `firstName`, `lastName`, `phoneNumber`,
`licenseNumber`, `licenseExpiryDate`, `active`. Create/update use the same
fields except `id` and `active`.

### Vehicles

- List: `GET /api/v1/vehicles` (`COMPANY_ADMIN`, `DISPATCHER`)
- Detail: `GET /api/v1/vehicles/{id}` (`COMPANY_ADMIN`, `DISPATCHER`)
- Create: `POST /api/v1/vehicles` (`COMPANY_ADMIN`)
- Update: `PUT /api/v1/vehicles/{id}` (`COMPANY_ADMIN`)
- Deactivate: `DELETE /api/v1/vehicles/{id}` (`COMPANY_ADMIN`)

Vehicle fields: `id`, `vehicleNumber`, `vehicleType`, `capacity`,
`registrationNumber`, `insuranceExpiryDate`, `active`. Capacity must be greater
than zero. Create/update use the same fields except `id` and `active`.

### Shipments and tracking

- List: `GET /api/v1/shipments`
- Detail with status timeline: `GET /api/v1/shipments/{id}`
- Create: `POST /api/v1/shipments` (`COMPANY_ADMIN`, `DISPATCHER`)
- Assign/reassign: `POST /api/v1/shipments/{id}/assignment`
  (`COMPANY_ADMIN`, `DISPATCHER`)
- Update status: `PATCH /api/v1/shipments/{id}/status`
- Public tracking: `GET /api/v1/tracking/{shipmentNumber}` (no login)

Admins and dispatchers can view company shipments; drivers can view only
shipments assigned to their linked driver. Create body:

```json
{
  "customerName": "Jane Customer",
  "customerPhone": "555-0199",
  "pickupAddress": "10 Pickup Road",
  "deliveryAddress": "25 Delivery Avenue",
  "weight": 750.0,
  "description": "Palletized goods",
  "remarks": "Handle with care",
  "estimatedDeliveryDate": "2026-12-20"
}
```

Shipment response includes `id`, `shipmentNumber`, customer and route fields,
`weight`, `description`, `estimatedDeliveryDate`, `status`, assigned driver and
vehicle IDs/names/numbers, `createdAt`, and `timeline`. Each timeline entry
includes `oldStatus`, `newStatus`, `remarks`, and `changedAt`.

Assignment body:

```json
{
  "driverId": 1,
  "vehicleId": 1,
  "remarks": "Assigned for morning delivery"
}
```

Status body:

```json
{
  "status": "ACCEPTED",
  "remarks": "Assignment accepted"
}
```

Statuses: `CREATED`, `ASSIGNED`, `ACCEPTED`, `PICKED_UP`, `IN_TRANSIT`,
`OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`. Assignment sets status to
`ASSIGNED`. Valid progression is
`ASSIGNED → ACCEPTED → PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED`.
Admins/dispatchers can cancel non-terminal shipments. Drivers can update only
their assigned shipment and cannot cancel it.

Public tracking returns `shipmentNumber`, `currentStatus`, `pickupLocation`,
`deliveryLocation`, and a timeline of `status`/`changedAt`. It does not expose
customer contact details or internal remarks.

### Shipment documents

- Upload: `POST /api/v1/shipments/{shipmentId}/documents`
- List metadata: `GET /api/v1/shipments/{shipmentId}/documents`
- Download: `GET /api/v1/documents/{documentId}/download`
- Delete: `DELETE /api/v1/documents/{documentId}` (`COMPANY_ADMIN`)

Upload as `multipart/form-data` with fields `documentType` and `file`.
Document types: `PICKUP_PROOF`, `DELIVERY_PROOF`, `INVOICE`. Drivers may upload
pickup/delivery proof for their assigned shipments; admins/dispatchers may
upload all types. Supported files are JPG/JPEG, PNG, and PDF, up to 10 MB.
Document metadata includes `id`, `shipmentId`, `shipmentNumber`,
`documentType`, `originalFileName`, `contentType`, `fileSize`, `uploadedBy`,
and `uploadedAt`.

### Invoices

- List: `GET /api/v1/invoices` (`COMPANY_ADMIN`, `DISPATCHER`)
- Detail: `GET /api/v1/invoices/{id}` (`COMPANY_ADMIN`, `DISPATCHER`)
- Create: `POST /api/v1/invoices` (`COMPANY_ADMIN`)
- Change payment status: `PATCH /api/v1/invoices/{id}/payment-status`
  (`COMPANY_ADMIN`)

Create body:

```json
{
  "shipmentId": 1,
  "invoiceDate": "2026-12-11",
  "amount": 1000.00,
  "tax": 180.00
}
```

The backend generates `invoiceNumber`, calculates `totalAmount`, and initializes
`paymentStatus` to `PENDING`. Each shipment can have one invoice. Payment
statuses are `PENDING`, `PAID`, and `OVERDUE`; allowed transitions are
`PENDING → PAID/OVERDUE` and `OVERDUE → PAID`.

Invoice response fields: `id`, `invoiceNumber`, `shipmentId`, `shipmentNumber`,
`invoiceDate`, `amount`, `tax`, `totalAmount`, `paymentStatus`, `createdAt`.

### Dashboards

- Admin: `GET /api/v1/dashboard/admin` (`COMPANY_ADMIN`)
- Dispatcher: `GET /api/v1/dashboard/dispatcher` (`COMPANY_ADMIN`, `DISPATCHER`)

Admin metrics: `totalShipments`, `activeShipments`, `deliveredShipments`,
`cancelledShipments`, `totalDrivers`, `totalVehicles`, `totalRevenue`,
`pendingPaymentAmount`, `pendingPaymentCount`.

Dispatcher metrics: `todaysShipments`, `assignedShipments`,
`inTransitShipments`, `delayedDeliveries`. “Today” and delay calculation use
UTC. Delayed shipments are active shipments with an estimated delivery date
before the current UTC date. Current `totalDrivers` and `totalVehicles` values
count active records only. `totalRevenue` sums invoice totals regardless of
payment status.

## Frontend screen scope

Implement screens described by `RePRODUCT_REQUIREMENTS.md`: login and company
registration; role-aware dashboards; company profile; user, driver, and vehicle
management; shipment list/create/detail/assignment/status timeline; invoice
list/detail/payment status; and public tracking. Include a driver experience
for assigned shipments, status updates, and proof uploads.

Use reusable API/client and form components. Include loading, empty, validation,
and server-error states. Keep API responses in typed models; do not duplicate
backend authorization or status rules as the sole enforcement.

## Error behavior and implementation notes

- `400`: invalid input or business rule violation; common response is
  `{"error":"..."}`.
- `401`: missing, expired, revoked, or invalid JWT; clear local auth state.
- `403`: authenticated role is not permitted.
- `404`: requested company-scoped record does not exist or is not visible.
- `409`: database uniqueness/data conflict.
- `413`: file exceeds upload size.
- Other framework errors may use Spring's standard error response shape.

The API currently has no pagination or list filters. The backend runs local
document storage under `./uploads` by default; do not treat file URLs as public.
Use the authenticated download endpoint. Remote object storage is deferred.
