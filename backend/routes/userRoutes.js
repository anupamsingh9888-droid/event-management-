import { Router } from 'express'
import {
  changePassword,
  getProfile,
  getUserDashboard,
  updateProfile,
} from '../controllers/userController.js'
import { protect } from '../middleware/authMiddleware.js'
import { uploadImage } from '../middleware/uploadMiddleware.js'
import { validateRequest } from '../middleware/validateMiddleware.js'
import { changePasswordValidator, updateProfileValidator } from '../validators/authValidator.js'

const router = Router()

router.use(protect)

router.get('/dashboard', getUserDashboard)
router.get('/profile', getProfile)
router.put(
  '/profile',
  uploadImage.single('profileImage'),
  updateProfileValidator,
  validateRequest,
  updateProfile
)
router.put('/change-password', changePasswordValidator, validateRequest, changePassword)

export default router
