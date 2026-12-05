import { Router } from 'express'
import {
  createEvent,
  deleteEvent,
  getCategories,
  getEventById,
  getEvents,
  getFeaturedEvents,
  getMyEvents,
  publishEvent,
  searchEvents,
  unpublishEvent,
  updateEvent,
} from '../controllers/eventController.js'
import { optionalAuth, protect } from '../middleware/authMiddleware.js'
import { requireOrganizer } from '../middleware/roleMiddleware.js'
import { uploadEventCoverImage } from '../middleware/uploadMiddleware.js'
import { validateRequest } from '../middleware/validateMiddleware.js'
import { createEventValidator, updateEventValidator } from '../validators/eventValidator.js'

const router = Router()

// Public static routes (must be declared before /:id)
router.get('/featured', getFeaturedEvents)
router.get('/categories', getCategories)
router.get('/search', searchEvents)

// Protected organizer/admin listing (must be declared before /:id)
router.get('/organizer/my-events', protect, requireOrganizer, getMyEvents)

// Public event listing & creation
router.get('/', getEvents)
router.post(
  '/',
  protect,
  requireOrganizer,
  uploadEventCoverImage,
  createEventValidator,
  validateRequest,
  createEvent
)

// Event lifecycle (publish / unpublish)
router.patch('/:id/publish', protect, requireOrganizer, publishEvent)
router.patch('/:id/unpublish', protect, requireOrganizer, unpublishEvent)

// Single event read / update / delete
router.get('/:id', optionalAuth, getEventById)
router.put(
  '/:id',
  protect,
  requireOrganizer,
  uploadEventCoverImage,
  updateEventValidator,
  validateRequest,
  updateEvent
)
router.delete('/:id', protect, requireOrganizer, deleteEvent)

export default router
