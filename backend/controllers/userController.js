import Booking from '../models/Booking.js'
import Favorite from '../models/Favorite.js'
import User from '../models/User.js'
import { buildUploadPublicPath, safeDeleteUploadedFile } from '../middleware/uploadMiddleware.js'
import { ApiError, asyncHandler, sendSuccess } from '../utils/ApiResponse.js'

export const getUserDashboard = asyncHandler(async (req, res) => {
  const userId = req.user._id
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  const [bookings, favoriteDocs] = await Promise.all([
    Booking.find({ user: userId })
      .populate({
        path: 'event',
        select:
          'title category city venue eventDate startTime ticketPrice coverImage status availableSeats totalSeats averageRating totalReviews',
      })
      .sort({ bookingDate: -1 })
      .lean(),
    Favorite.find({ user: userId })
      .populate({
        path: 'event',
        select:
          'title category city venue eventDate startTime ticketPrice coverImage status availableSeats totalSeats averageRating totalReviews',
      })
      .sort({ createdAt: -1 })
      .lean(),
  ])

  const upcomingBookings = bookings.filter(
    (b) =>
      b.bookingStatus === 'confirmed' &&
      b.event &&
      new Date(b.event.eventDate) >= startOfToday
  )

  const pastBookings = bookings.filter(
    (b) =>
      b.bookingStatus === 'confirmed' &&
      b.event &&
      new Date(b.event.eventDate) < startOfToday
  )

  const favoriteEvents = favoriteDocs
    .filter((f) => f.event && f.event.status === 'published')
    .map((f) => f.event)

  const confirmedBookings = bookings.filter((b) => b.bookingStatus === 'confirmed').length
  const cancelledBookings = bookings.filter((b) => b.bookingStatus === 'cancelled').length

  return sendSuccess(
    res,
    200,
    {
      stats: {
        upcomingEvents: upcomingBookings.length,
        pastEvents: pastBookings.length,
        totalBookings: bookings.length,
        confirmedBookings,
        cancelledBookings,
        favoriteCount: favoriteEvents.length,
      },
      bookingStatusSummary: {
        confirmed: confirmedBookings,
        cancelled: cancelledBookings,
      },
      recentBookings: bookings.slice(0, 5),
      upcomingBookings,
      pastBookings,
      favoriteEvents,
      profile: req.user.toSafeJSON(),
    },
    'User dashboard loaded.'
  )
})

export const getProfile = asyncHandler(async (req, res) => {
  const userId = req.user._id
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  const [bookings, favoriteCount] = await Promise.all([
    Booking.find({ user: userId }).populate('event', 'eventDate').lean(),
    Favorite.countDocuments({ user: userId }),
  ])

  const upcomingCount = bookings.filter(
    (b) =>
      b.bookingStatus === 'confirmed' &&
      b.event &&
      new Date(b.event.eventDate) >= startOfToday
  ).length

  return sendSuccess(
    res,
    200,
    {
      user: req.user.toSafeJSON(),
      stats: {
        totalBookings: bookings.length,
        upcomingEvents: upcomingCount,
        favoriteCount,
      },
    },
    'Profile fetched.'
  )
})

export const updateProfile = asyncHandler(async (req, res) => {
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
