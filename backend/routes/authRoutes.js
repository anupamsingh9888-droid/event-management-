import { Router } from 'express'
import {
  changePassword,
  forgotPassword,
  getMe,
  login,
  logout,
  register,
  resetPassword,
  updateProfile,
} from '../controllers/authController.js'
import { protect } from '../middleware/authMiddleware.js'
import {
  forgotPasswordRateLimiter,
  loginRateLimiter,
  registerRateLimiter,
} from '../middleware/rateLimitMiddleware.js'
import { uploadImage } from '../middleware/uploadMiddleware.js'
import { validateRequest } from '../middleware/validateMiddleware.js'
import {
  changePasswordValidator,
  forgotPasswordValidator,
  loginValidator,
  registerValidator,
  resetPasswordParamValidator,
  resetPasswordValidator,
  updateProfileValidator,
} from '../validators/authValidator.js'

const router = Router()

router.post('/register', registerRateLimiter, registerValidator, validateRequest, register)
router.post('/login', loginRateLimiter, loginValidator, validateRequest, login)
router.post('/logout', logout)
router.get('/me', protect, getMe)
router.put(
  '/update-profile',
  protect,
  uploadImage.single('profileImage'),
  updateProfileValidator,
  validateRequest,
  updateProfile
)
router.put(
  '/change-password',
  protect,
  changePasswordValidator,
  validateRequest,
  changePassword
)
router.post(
  '/forgot-password',
  forgotPasswordRateLimiter,
  forgotPasswordValidator,
  validateRequest,
  forgotPassword
)
router.post(
  '/reset-password/:token',
  resetPasswordParamValidator,
  validateRequest,
  resetPassword
)
router.post('/reset-password', resetPasswordValidator, validateRequest, resetPassword)

export default router
