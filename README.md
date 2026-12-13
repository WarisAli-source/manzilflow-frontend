# Manzilflow Frontend

Responsive logistics operations UI built with React, TypeScript, Vite, and Material UI. It connects to the Manzilflow Spring Boot API.

## Local development

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local`. For local development, leave `VITE_API_BASE_URL` empty: Vite proxies `/api` requests to `http://localhost:8080`. For a deployed frontend, set it to the backend origin and allow the deployed frontend origin in the backend's `CORS_ALLOWED_ORIGINS`.
3. Start the frontend with `npm run dev`.

The backend API contract and implemented routes are documented in `BACKEND_API_HANDOFF.md` and the live OpenAPI document. The shared typed client uses implemented `/api/v1` routes and honors the shipment endpoint's page response.

## Available commands

- `npm run dev` — start Vite
- `npm run lint` — run ESLint
- `npm run build` — type-check and create the production bundle
- `npm run preview` — preview the production bundle

## Implemented areas

- Company registration, sign-in, and sign-out
- Role-aware admin and dispatcher dashboards
- Company profile and admin team management
- Driver and vehicle management
- Shipment creation, assignment, timeline/status updates, and document uploads/downloads
- Driver shipment workflow and pickup/delivery proof uploads
- Delivery OTP verification, proof-of-delivery records, driver live location sharing, dispatch availability, and assignment history
- Live dispatcher fleet map, and customer/public shipment maps with recent GPS trails, ETA, and delayed-shipment indicators
- Customer phone registration/verification, login/password reset, linked shipment tracking, private delivery OTP display, concern submission, and concern status/response history
- Company customer-concern queue and responses
- Customer return requests for delivered shipments, customer return history/location tracking, company review and pickup assignment, and driver return status/location updates
- Receiver phone updates, automatic customer linking/invitation messaging, invitation audit history, and notification navigation to related shipments, concerns, and returns
- In-app notification inbox for staff and customers, with unread counts and read-state actions
- Invoice creation, payment recording/receipts, payment history, status management, searchable payment-status filters, and client-generated PDF downloads
- Public shipment tracking at `/track/{shipmentNumber}`
- Persistent light/dark theme toggle across sign-in, customer portal, operations, and public tracking

Company and customer password sign-in both require a six-digit OTP challenge followed by API verification before a session is created. Requesting another sign-in code re-submits the credentials to the implemented login route and is subject to backend rate limits. Customer registration phone verification remains a separate flow.

Access is enforced by the backend. The frontend hides controls that are not available to the current role and clears the relevant local session when the API returns `401`. Customer delivery codes are available only in the authenticated customer portal while a shipment is out for delivery; public tracking never displays them.

Live maps display driver-submitted GPS coordinates; shipment addresses are not geocoded and the map does not provide road routing or traffic-based ETAs. Driver live sharing requires browser location permission and a secure browser context (HTTPS, or localhost). The map uses OpenStreetMap tiles with attribution; review the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) and use a hosted provider or self-hosted tiles for production traffic.
