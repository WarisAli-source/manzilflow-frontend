/* Sample data for the no-login demo. Nothing here reaches the server. */
export const DEMO_TOKEN = 'demo'

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString()
const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10)
const location = (latitude: number, longitude: number) => ({ latitude, longitude, accuracyMeters: 12, recordedAt: hoursAgo(0.02), estimatedArrivalAt: new Date(Date.now() + 5400_000).toISOString() })
const flow = ['CREATED', 'ASSIGNED', 'ACCEPTED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED']
const timeline = (status: string) => flow.slice(0, flow.indexOf(status) + 1).map((step, index) => ({ oldStatus: index ? flow[index - 1] : null, newStatus: step, status: step, remarks: null, changedAt: hoursAgo(30 - index * 4) }))

const drivers = [
  { id: 1, driverCode: 'DRV-001', firstName: 'Ravi', lastName: 'Kumar', phoneNumber: '+919800000001', licenseNumber: 'MH12-2020-0001', licenseExpiryDate: day(400), active: true },
  { id: 2, driverCode: 'DRV-002', firstName: 'Imran', lastName: 'Shaikh', phoneNumber: '+919800000002', licenseNumber: 'MH14-2019-0042', licenseExpiryDate: day(18), active: true },
]
const vehicles = [
  { id: 1, vehicleNumber: 'MH 12 AB 1234', vehicleType: 'Tata Ace', capacity: 750, registrationNumber: 'REG-1001', insuranceExpiryDate: day(220), active: true },
  { id: 2, vehicleNumber: 'MH 14 CD 5678', vehicleType: 'Eicher 14ft', capacity: 4000, registrationNumber: 'REG-1002', insuranceExpiryDate: day(9), active: true },
]
const shipment = (id: number, status: string, customerName: string, pickupAddress: string, deliveryAddress: string, driver: number | null) => ({
  id, shipmentNumber: `MF-DEMO-${1000 + id}`, customerName, customerPhone: `+9198765000${10 + id}`, pickupAddress, deliveryAddress,
  weight: 12 * id, description: 'Sample consignment', estimatedDeliveryDate: day(id === 3 ? -1 : 1), status,
  assignedDriverId: driver, assignedDriverName: driver ? `${drivers[driver - 1].firstName} ${drivers[driver - 1].lastName}` : null,
  assignedVehicleId: driver, assignedVehicleNumber: driver ? vehicles[driver - 1].vehicleNumber : null,
  createdAt: hoursAgo(30 + id), timeline: timeline(status),
})
const shipments = [
  shipment(1, 'IN_TRANSIT', 'Priya Sharma', 'Bhosari MIDC, Pune', 'Andheri East, Mumbai', 1),
  shipment(2, 'OUT_FOR_DELIVERY', 'Arjun Mehta', 'Hinjewadi, Pune', 'Koregaon Park, Pune', 2),
  shipment(3, 'DELIVERED', 'Neha Joshi', 'Vashi, Navi Mumbai', 'Nashik Road, Nashik', 1),
  shipment(4, 'CREATED', 'Sameer Khan', 'Chakan, Pune', 'Satara', null),
]
const positions: Record<number, ReturnType<typeof location>> = { 1: location(18.93, 73.26), 2: location(18.536, 73.89) }
const company = { id: 1, name: 'Sahyadri Logistics (Demo)', email: 'demo@manzilflow.example', phone: '+912000000000', gstNumber: '27ABCDE1234F1Z5', address: 'Pune, Maharashtra', active: true }
const invoice = (id: number, shipmentId: number, amount: number, paid: number) => ({
  id, invoiceNumber: `INV-DEMO-${id}`, shipmentId, shipmentNumber: `MF-DEMO-${1000 + shipmentId}`, invoiceDate: day(-3), dueDate: day(27), paymentTermsDays: 30,
  currencyCode: 'INR', amount, tax: amount * 0.18, taxRate: 18, totalAmount: amount * 1.18, paidAmount: paid, balanceDue: amount * 1.18 - paid,
  paymentStatus: paid === 0 ? 'PENDING' : paid >= amount * 1.18 ? 'PAID' : 'PARTIALLY_PAID', createdAt: hoursAgo(60),
})
const invoices = [invoice(1, 3, 5000, 5900), invoice(2, 1, 8200, 2000), invoice(3, 2, 3100, 0)]
const concerns = [{ id: 1, shipmentId: 3, shipmentNumber: 'MF-DEMO-1003', category: 'DAMAGED', description: 'One carton arrived dented.', status: 'OPEN', companyResponse: null, createdAt: hoursAgo(5), updatedAt: hoursAgo(5), respondedAt: null, timeline: [], attachments: [] }]
const notifications = [{ id: 1, title: 'Shipment status updated', message: 'Shipment MF-DEMO-1002 status is now out for delivery.', relatedType: 'SHIPMENT', relatedId: 2, createdAt: hoursAgo(1), readAt: null }]
const customerShipments = shipments.slice(0, 3).map((item) => ({ ...item, deliveryConfirmed: item.status === 'DELIVERED', deliveryOtp: item.status === 'OUT_FOR_DELIVERY' ? '482913' : null, deliveryOtpExpiresAt: item.status === 'OUT_FOR_DELIVERY' ? new Date(Date.now() + 3600_000).toISOString() : null }))

export const demoStaff = (role: 'COMPANY_ADMIN' | 'DRIVER') => ({ accessToken: DEMO_TOKEN, companyId: 1, email: 'demo@manzilflow.example', firstName: role === 'DRIVER' ? 'Ravi' : 'Demo', lastName: role === 'DRIVER' ? 'Kumar' : 'Admin', role })
export const demoCustomer = { accessToken: DEMO_TOKEN, phoneNumber: '+919876500011', role: 'CUSTOMER' as const }

const goQuote = [
  { vehicleType: 'BIKE', distanceKm: 6.4, fare: 71 },
  { vehicleType: 'AUTO', distanceKm: 6.4, fare: 117 },
  { vehicleType: 'MINI_TRUCK', distanceKm: 6.4, fare: 310 },
]
const goDemoOrder = {
  id: 1, status: 'PICKED_UP', vehicleType: 'BIKE', pickupAddress: 'Connaught Place, New Delhi', pickupLat: 28.6315, pickupLng: 77.2167,
  dropAddress: 'India Gate, New Delhi', dropLat: 28.6129, dropLng: 77.2295, itemDescription: 'Documents', receiverName: 'Anita Sharma',
  receiverPhone: '+919876500022', distanceKm: 3.4, fare: 67, paymentMode: 'CASH', deliveryCode: '482913', customerPhone: '+919876500011',
  driverName: 'Ravi Kumar', driverPhone: '+919876500033', driverLat: 28.6228, driverLng: 77.2231, driverLocationAt: new Date().toISOString(),
  createdAt: new Date(Date.now() - 3600_000).toISOString(), assignedAt: null, pickedUpAt: null, deliveredAt: null, cancelReason: null, rating: null,
}

const goDemoAvailable = [{
  id: 2, vehicleType: 'BIKE', pickupAddress: 'Karol Bagh, New Delhi', pickupLat: 28.6519, pickupLng: 77.1907,
  dropAddress: 'Rajouri Garden, New Delhi', dropLat: 28.6492, dropLng: 77.1214, itemDescription: 'Small parcel',
  distanceKm: 7.1, fare: 112, youEarn: 95, pickupDistanceKm: 1.8, paymentMode: 'CASH',
  createdAt: new Date().toISOString(),
}]
let goDemoOnline = false
const goDemoAccepted = new Set<number>()

export function demoResponse(path: string, method: string, body?: unknown): unknown {
  const route = path.split('?')[0]
  if (route === '/auth/logout' || route.endsWith('/read') || route.endsWith('/read-all')) return undefined
  if (route === '/go/quote') return goQuote
  if (route === '/go/driver/online') {
    goDemoOnline = Boolean((body as { online?: unknown } | undefined)?.online)
    return { online: goDemoOnline }
  }
  const acceptMatch = route.match(/^\/go\/driver\/jobs\/(\d+)\/accept$/)
  if (acceptMatch) {
    goDemoAccepted.add(Number(acceptMatch[1]))
    return { ...goDemoOrder, id: Number(acceptMatch[1]), status: 'ASSIGNED', deliveryCode: null }
  }
  if (method !== 'GET') throw new Error('This is a demo, so changes are not saved.')
  if (route === '/go/orders') return [goDemoOrder]
  if (route === '/go/driver/available') return goDemoOnline ? goDemoAvailable.filter((job) => !goDemoAccepted.has(job.id)) : []
  if (route === '/go/driver/jobs') return [{ ...goDemoOrder, deliveryCode: null, status: 'ASSIGNED' }]
  const id = Number(route.match(/\/(\d+)(\/|$)/)?.[1])
  const byId = <T extends { id: number }>(list: T[]) => list.find((item) => item.id === id) ?? list[0]
  if (route === '/company') return company
  if (route === '/users') return [{ id: 1, firstName: 'Demo', lastName: 'Admin', email: 'demo@manzilflow.example', role: 'COMPANY_ADMIN', driverId: null, enabled: true }]
  if (route === '/drivers') return drivers
  if (route === '/vehicles') return vehicles
  if (route.startsWith('/drivers/')) return byId(drivers)
  if (route === '/shipments') {
    const list = localStorage.getItem('manzilflow.auth')?.includes('"DRIVER"') ? shipments.filter((item) => item.assignedDriverId === 1) : shipments
    return { content: list, totalElements: list.length, totalPages: 1, number: 0, size: 100, first: true, last: true }
  }
  if (route.startsWith('/shipments/')) return /\/(documents|assignment-history|customer-invitation)/.test(route) ? [] : route.endsWith('tracking') ? { latestLocation: positions[id] ?? null, locationHistory: [] } : route.endsWith('proof-of-delivery') ? null : byId(shipments)
  if (route === '/dashboard/admin') return { totalShipments: 4, activeShipments: 2, deliveredShipments: 1, cancelledShipments: 0, totalDrivers: 2, totalVehicles: 2, totalRevenue: 7900, pendingPaymentAmount: 11334, pendingPaymentCount: 2 }
  if (route === '/dashboard/dispatcher') return { todaysShipments: 4, assignedShipments: 1, inTransitShipments: 2, delayedDeliveries: 0 }
  if (route === '/dispatch/map') return { generatedAt: hoursAgo(0), shipments: shipments.filter((item) => positions[item.id]).map((item) => ({ ...item, shipmentId: item.id, delayed: false, latestLocation: positions[item.id] })) }
  if (route === '/dispatch/availability') return { drivers, vehicles }
  if (route === '/invoices') return invoices
  if (route.startsWith('/invoices/')) return route.endsWith('payments') || route.endsWith('history') ? [] : byId(invoices)
  if (route.startsWith('/concerns')) return concerns
  if (route === '/notifications' || route === '/customer/notifications') return notifications
  if (route.endsWith('unread-count')) return { unreadCount: 1 }
  if (route === '/customer/shipments') return customerShipments
  if (route.startsWith('/customer/shipments/')) return byId(customerShipments)
  if (route.startsWith('/tracking/')) return { shipmentNumber: 'MF-DEMO-1001', currentStatus: 'IN_TRANSIT', pickupLocation: 'Pune', deliveryLocation: 'Mumbai', timeline: timeline('IN_TRANSIT') }
  return []
}
