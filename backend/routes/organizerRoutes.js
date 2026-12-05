import { Router } from 'express'
import {
  createCoupon,
  deleteCoupon,
  getOrganizerCoupons,
  updateCoupon,
} from '../controllers/couponController.js'
import {
  createOrganizerEvent,
  deleteOrganizerEvent,
  getEventAttendees,
  getOrganizerAnalytics,
  getOrganizerDashboard,
  getOrganizerEventById,
  getOrganizerEvents,
  updateOrganizerEvent,
} from '../controllers/organizerController.js'
import { protect } from '../middleware/authMiddleware.js'
import { authorizeRoles } from '../middleware/roleMiddleware.js'
import { uploadEventCoverImage } from '../middleware/uploadMiddleware.js'
import { validateRequest } from '../middleware/validateMiddleware.js'
import { couponManageValidator } from '../validators/bookingValidator.js'
import { createEventValidator, updateEventValidator } from '../validators/eventValidator.js'

const router = Router()

router.use(protect, authorizeRoles('organizer', 'admin'))

router.get('/dashboard', getOrganizerDashboard)
router.get('/analytics', getOrganizerAnalytics)

router.post(
  '/events',
  uploadEventCoverImage,
  createEventValidator,
  validateRequest,
  createOrganizerEvent
)
router.get('/events', getOrganizerEvents)
router.get('/events/:id/attendees', getEventAttendees)
router.get('/events/:id', getOrganizerEventById)
router.put(
  '/events/:id',
  uploadEventCoverImage,
  updateEventValidator,
  validateRequest,
  updateOrganizerEvent
)
router.delete('/events/:id', deleteOrganizerEvent)

router.post('/coupons', couponManageValidator, validateRequest, createCoupon)
router.get('/coupons', getOrganizerCoupons)
router.put('/coupons/:id', updateCoupon)
router.delete('/coupons/:id', deleteCoupon)

export default router
