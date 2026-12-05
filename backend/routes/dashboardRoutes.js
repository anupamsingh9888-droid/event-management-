import { Router } from 'express'
import { getOrganizerDashboard } from '../controllers/organizerController.js'
import { getUserDashboard } from '../controllers/userController.js'
import { protect } from '../middleware/authMiddleware.js'
import { requireOrganizer } from '../middleware/roleMiddleware.js'

const router = Router()

router.get('/user', protect, getUserDashboard)
router.get('/organizer', protect, requireOrganizer, getOrganizerDashboard)

export default router
