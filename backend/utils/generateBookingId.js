import crypto from 'node:crypto'

export function generateBookingId() {
  return `EVT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
}

export function generateTicketCode() {
  return `TKT-${crypto.randomBytes(5).toString('hex').toUpperCase()}`
}
