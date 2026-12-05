import { Router } from 'express'
import {
  cancelBooking,
  createBooking,
  getBookingById,
  getMyBookings,
  getOrganizerBookings,
  verifyTicketCode,
} from '../controllers/bookingController.js'
import { protect } from '../middleware/authMiddleware.js'
import { requireOrganizer } from '../middleware/roleMiddleware.js'
import { validateRequest } from '../middleware/validateMiddleware.js'
import { createBookingValidator } from '../validators/bookingValidator.js'

const router = Router()

router.use(protect)

router.post('/', createBookingValidator, validateRequest, createBooking)
router.get('/my-bookings', getMyBookings)
router.get('/organizer/all', requireOrganizer, getOrganizerBookings)
router.get('/ticket/:ticketCode', requireOrganizer, verifyTicketCode)
router.get('/:id', getBookingById)
router.patch('/:id/cancel', cancelBooking)

export default router
