import { Router } from 'express'
import { body } from 'express-validator'
import {
  bootstrapAdmin,
  deleteEventAdmin,
  getAdminBootstrapStatus,
  getAllBookings,
  getAllEvents,
  getAllUsers,
  getPlatformStats,
  toggleUserStatus,
} from '../controllers/adminController.js'
import { protect } from '../middleware/authMiddleware.js'
import { authorizeRoles } from '../middleware/roleMiddleware.js'
import { validateRequest } from '../middleware/validateMiddleware.js'

const router = Router()

router.get('/bootstrap-status', getAdminBootstrapStatus)
router.post(
  '/bootstrap',
  [
    body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Name is required.'),
    body('email').isString().trim().isEmail().withMessage('Valid email is required.').normalizeEmail(),
    body('password')
      .isString()
      .isLength({ min: 8, max: 128 })
      .withMessage('Password must be at least 8 characters.'),
  ],
  validateRequest,
  bootstrapAdmin
)

router.use(protect, authorizeRoles('admin'))

router.get('/dashboard', getPlatformStats)
router.get('/stats', getPlatformStats)
router.get('/users', getAllUsers)
router.patch('/users/:id/status', toggleUserStatus)
router.get('/events', getAllEvents)
router.delete('/events/:id', deleteEventAdmin)
router.get('/bookings', getAllBookings)

export default router
