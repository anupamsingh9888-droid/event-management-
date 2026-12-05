import { Router } from 'express'
import {
  createCoupon,
  deleteCoupon,
  getOrganizerCoupons,
  updateCoupon,
  validateCoupon,
} from '../controllers/couponController.js'
import { protect } from '../middleware/authMiddleware.js'
import { requireAdmin } from '../middleware/roleMiddleware.js'
import { validateRequest } from '../middleware/validateMiddleware.js'
import { couponManageValidator, validateCouponValidator } from '../validators/bookingValidator.js'

const router = Router()

router.post('/validate', protect, validateCouponValidator, validateRequest, validateCoupon)

// Admin coupon management endpoints
router.get('/', protect, requireAdmin, getOrganizerCoupons)
router.post('/', protect, requireAdmin, couponManageValidator, validateRequest, createCoupon)
router.put('/:id', protect, requireAdmin, updateCoupon)
router.delete('/:id', protect, requireAdmin, deleteCoupon)

export default router
