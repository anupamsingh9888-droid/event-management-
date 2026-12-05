import mongoose from 'mongoose'
import Booking from '../models/Booking.js'
import Coupon from '../models/Coupon.js'
import Event from '../models/Event.js'
import Favorite from '../models/Favorite.js'
import Review from '../models/Review.js'
import User from '../models/User.js'
import { safeDeleteUploadedFile } from '../middleware/uploadMiddleware.js'
import { ApiError, asyncHandler, sendSuccess } from '../utils/ApiResponse.js'
import { generateToken, setAuthCookie } from '../utils/generateToken.js'

export const getAdminBootstrapStatus = asyncHandler(async (_req, res) => {
  const adminCount = await User.countDocuments({ role: 'admin' })
  const envConfigured = Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim())
  return sendSuccess(res, 200, {
    needsBootstrap: adminCount === 0 && !envConfigured,
    hasAdmin: adminCount > 0,
    envConfigured,
  })
})

let bootstrapInFlight = false

export const bootstrapAdmin = asyncHandler(async (req, res) => {
  if (process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim()) {
    throw new ApiError(403, 'Admin credentials are configured via server environment variables.')
  }

  if (bootstrapInFlight) {
    throw new ApiError(409, 'Administrator setup is already in progress.')
  }
  bootstrapInFlight = true

  try {
    const existingAdmin = await User.exists({ role: 'admin' })
    if (existingAdmin) {
      throw new ApiError(403, 'An administrator account has already been claimed.')
    }

    const { name, email, password } = req.body
    const normalizedEmail = String(email).toLowerCase().trim()

    const existingEmail = await User.findOne({ email: normalizedEmail })
    if (existingEmail) {
      throw new ApiError(409, 'An account with this email already exists.')
    }

    const admin = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: String(password),
      role: 'admin',
      isActive: true,
    })

    const token = generateToken(admin)
    setAuthCookie(req, res, token)

    return sendSuccess(
      res,
      201,
      { user: admin.toSafeJSON(), token },
      'Administrator account created and bootstrap locked.'
    )
  } finally {
    bootstrapInFlight = false
  }
})

export const getPlatformStats = asyncHandler(async (_req, res) => {
  const [userCounts, eventCounts, bookingStats, couponCounts, organizersList, recentBookings] =
    await Promise.all([
      User.aggregate([
        {
          $group: {
            _id: '$role',
            count: { $sum: 1 },
            active: { $sum: { $cond: ['$isActive', 1, 0] } },
          },
        },
      ]),
      Event.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      Booking.aggregate([
        {
          $group: {
            _id: '$bookingStatus',
            count: { $sum: 1 },
            tickets: { $sum: '$quantity' },
            revenue: { $sum: '$totalAmount' },
          },
        },
      ]),
      Coupon.aggregate([
        {
          $group: {
            _id: '$isActive',
            count: { $sum: 1 },
          },
        },
      ]),
      User.find({ role: 'organizer' })
        .select('name email phone isActive createdAt')
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
      Booking.find()
        .populate('user', 'name email')
        .populate('event', 'title city eventDate')
        .sort({ bookingDate: -1 })
        .limit(10)
        .lean(),
    ])

  const totalUsers = userCounts.reduce((sum, u) => sum + u.count, 0)
  const organizers = userCounts.find((u) => u._id === 'organizer')?.count || 0
  const totalEvents = eventCounts.reduce((sum, e) => sum + e.count, 0)
  const publishedEvents = eventCounts.find((e) => e._id === 'published')?.count || 0
  const draftEvents = eventCounts.find((e) => e._id === 'draft')?.count || 0
  const confirmed = bookingStats.find((b) => b._id === 'confirmed') || {
    count: 0,
    tickets: 0,
    revenue: 0,
  }
  const cancelled = bookingStats.find((b) => b._id === 'cancelled') || { count: 0 }
  const activeCoupons = couponCounts.find((c) => c._id === true)?.count || 0
  const totalCoupons = couponCounts.reduce((sum, c) => sum + c.count, 0)

  return sendSuccess(
    res,
    200,
    {
      stats: {
        totalUsers,
        organizers,
        totalEvents,
        publishedEvents,
        draftEvents,
        totalBookings: confirmed.count + cancelled.count,
        confirmedBookings: confirmed.count,
        cancelledBookings: cancelled.count,
        totalTicketsSold: confirmed.tickets,
        totalRevenue: confirmed.revenue,
        totalCoupons,
        activeCoupons,
      },
      organizers: organizersList,
      recentBookings,
    },
    'Admin dashboard loaded.'
  )
})

export const getAllUsers = asyncHandler(async (_req, res) => {
  const users = await User.find().sort({ createdAt: -1 }).lean()
  return sendSuccess(
    res,
    200,
    {
      users: users.map((u) => ({
        _id: u._id,
        id: String(u._id),
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        profileImage: u.profileImage || '',
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt,
      })),
    },
    'All users fetched.'
  )
})

export const toggleUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid user ID.')
  }

  if (String(id) === String(req.user._id)) {
    throw new ApiError(400, 'You cannot deactivate your own administrator account.')
  }

  const user = await User.findById(id)
  if (!user) {
    throw new ApiError(404, 'User not found.')
  }

  user.isActive =
    typeof req.body.isActive === 'boolean' ? req.body.isActive : !user.isActive
  await user.save()

  return sendSuccess(
    res,
    200,
    { user: user.toSafeJSON() },
    `User account ${user.isActive ? 'activated' : 'deactivated'}.`
  )
})

export const getAllEvents = asyncHandler(async (_req, res) => {
  const events = await Event.find()
    .populate('organizer', 'name email role')
    .sort({ createdAt: -1 })
    .lean()

  return sendSuccess(res, 200, { events }, 'All events fetched.')
})

export const deleteEventAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid event ID.')
  }

  const event = await Event.findById(id)
  if (!event) {
    throw new ApiError(404, 'Event not found.')
  }

  await Promise.all([
    Booking.updateMany(
      { event: event._id, bookingStatus: 'confirmed' },
      { $set: { bookingStatus: 'cancelled', paymentStatus: 'refunded' } }
    ),
    Favorite.deleteMany({ event: event._id }),
    Review.deleteMany({ event: event._id }),
    Coupon.updateMany({ applicableEvent: event._id }, { $set: { isActive: false } }),
  ])

  if (event.coverImage) {
    safeDeleteUploadedFile(event.coverImage)
  }

  await event.deleteOne()

  return sendSuccess(res, 200, null, 'Event removed by administrator.')
})

export const getAllBookings = asyncHandler(async (_req, res) => {
  const bookings = await Booking.find()
    .populate('user', 'name email')
    .populate('event', 'title city venue eventDate')
    .sort({ bookingDate: -1 })
    .limit(100)
    .lean()

  return sendSuccess(res, 200, { bookings }, 'All bookings fetched.')
})
