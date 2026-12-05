import { Router } from 'express'
import {
  addReview,
  deleteReview,
  getEventReviews,
  updateReview,
} from '../controllers/reviewController.js'
import { protect } from '../middleware/authMiddleware.js'
import { validateRequest } from '../middleware/validateMiddleware.js'
import { reviewValidator } from '../validators/bookingValidator.js'

const router = Router()

router.get('/:eventId', getEventReviews)
router.post('/:eventId', protect, reviewValidator, validateRequest, addReview)
router.put('/:reviewId', protect, reviewValidator, validateRequest, updateReview)
router.delete('/:reviewId', protect, deleteReview)

export default router
