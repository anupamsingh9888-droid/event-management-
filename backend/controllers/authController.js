import crypto from 'node:crypto'
import User from '../models/User.js'
import { buildUploadPublicPath, safeDeleteUploadedFile } from '../middleware/uploadMiddleware.js'
import { ApiError, asyncHandler, sendSuccess } from '../utils/ApiResponse.js'
import { clearAuthCookie, generateToken, setAuthCookie } from '../utils/generateToken.js'

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone = '' } = req.body

  // Public registration must always create a standard user account
  if (req.body.role !== undefined && req.body.role !== 'user') {
    throw new ApiError(
      403,
      'Public registration only creates standard user accounts. Elevated roles cannot be self-assigned.'
    )
  }

  const normalizedEmail = String(email).toLowerCase().trim()
  const existing = await User.findOne({ email: normalizedEmail })
  if (existing) {
    throw new ApiError(409, 'An account with this email address already exists.')
  }

  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: String(password),
    phone: String(phone || '').trim(),
    role: 'user',
  })

  const token = generateToken(user)
  setAuthCookie(req, res, token)

  return sendSuccess(
    res,
    201,
    { user: user.toSafeJSON(), token },
    'Account created successfully.'
  )
})

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body
  const normalizedEmail = String(email).toLowerCase().trim()

  const user = await User.findOne({ email: normalizedEmail }).select('+password')
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.')
  }

  if (!user.isActive) {
    throw new ApiError(403, 'This account has been deactivated. Please contact an administrator.')
  }

  const isMatch = await user.comparePassword(password)
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.')
  }

  const token = generateToken(user)
  setAuthCookie(req, res, token)

  return sendSuccess(
    res,
    200,
    { user: user.toSafeJSON(), token },
    'Logged in successfully.'
  )
})

export const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(req, res)
  return sendSuccess(res, 200, null, 'Logged out successfully.')
})

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, 200, { user: req.user.toSafeJSON() }, 'Current user profile fetched.')
})

export const updateProfile = asyncHandler(async (req, res) => {
  // Always resolve target user exclusively from verified JWT (req.user._id)
  const user = await User.findById(req.user._id)
  if (!user) {
    throw new ApiError(404, 'User not found.')
  }

  if (typeof req.body.name === 'string' && req.body.name.trim()) {
    user.name = req.body.name.trim()
  }

  if (typeof req.body.phone === 'string') {
    user.phone = req.body.phone.trim()
  }

  if (typeof req.body.email === 'string' && req.body.email.trim()) {
    const normalizedEmail = req.body.email.toLowerCase().trim()
    if (normalizedEmail !== user.email) {
      const existing = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } })
      if (existing) {
        throw new ApiError(409, 'This email address is already in use by another account.')
      }
      user.email = normalizedEmail
    }
  }

  if (req.file) {
    const previousImage = user.profileImage
    user.profileImage = buildUploadPublicPath(req.file.filename)
    if (previousImage) {
      safeDeleteUploadedFile(previousImage)
    }
  }

  await user.save()

  return sendSuccess(res, 200, { user: user.toSafeJSON() }, 'Profile updated successfully.')
})

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body

  // Always resolve target user exclusively from verified JWT (req.user._id)
  const user = await User.findById(req.user._id).select('+password')
  if (!user) {
    throw new ApiError(404, 'User not found.')
  }

  const isValid = await user.comparePassword(currentPassword)
  if (!isValid) {
    throw new ApiError(400, 'Current password is incorrect.')
  }

  if (currentPassword === newPassword) {
    throw new ApiError(400, 'New password must be different from your current password.')
  }

  user.password = String(newPassword)
  await user.save()

  return sendSuccess(res, 200, null, 'Password updated successfully.')
})

export const forgotPassword = asyncHandler(async (req, res) => {
  const normalizedEmail = String(req.body.email).toLowerCase().trim()
  const user = await User.findOne({ email: normalizedEmail })

  if (user && user.isActive) {
    // Generate and persist only a SHA-256 hash + 15-minute expiry; never log or return raw token
    user.createPasswordResetToken()
    await user.save({ validateBeforeSave: false })
  }

  return sendSuccess(
    res,
    200,
    {
      resetRequested: true,
      expiresInMinutes: 15,
    },
    'If an account with that email exists, password reset instructions have been prepared.'
  )
})

export const resetPassword = asyncHandler(async (req, res) => {
  const rawToken = req.params.token || req.body.token
  const nextPassword = req.body.newPassword || req.body.password

  if (!rawToken || typeof rawToken !== 'string') {
    throw new ApiError(400, 'Password reset token is required.')
  }

  const hashedToken = crypto.createHash('sha256').update(rawToken.trim()).digest('hex')

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+password +resetPasswordToken +resetPasswordExpires')

  if (!user) {
    throw new ApiError(400, 'Password reset token is invalid or has expired.')
  }

  user.password = String(nextPassword)
  user.resetPasswordToken = undefined
  user.resetPasswordExpires = undefined
  await user.save()

  clearAuthCookie(req, res)

  return sendSuccess(
    res,
    200,
    null,
    'Password reset successfully. Please log in with your new password.'
  )
})
