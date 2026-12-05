import mongoose from 'mongoose'
import Booking from '../models/Booking.js'
import Coupon from '../models/Coupon.js'
import Event from '../models/Event.js'
import { ApiError, asyncHandler, sendSuccess } from '../utils/ApiResponse.js'
import { generateBookingId, generateTicketCode } from '../utils/generateBookingId.js'

const VIP_SURCHARGE_PER_TICKET = 25

export function computeBaseAmount(event, quantity, ticketTier = 'General admission') {
  const unitPrice = Number(event.ticketPrice) + (ticketTier === 'VIP' ? VIP_SURCHARGE_PER_TICKET : 0)
  return Math.round(unitPrice * quantity * 100) / 100
}

export function evaluateCouponForOrder(coupon, event, originalAmount) {
  if (!coupon || !coupon.isActive) {
    throw new ApiError(400, 'Coupon code is invalid or inactive.')
  }
  if (new Date(coupon.expiryDate) <= new Date()) {
    throw new ApiError(400, 'This coupon has expired.')
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    throw new ApiError(400, 'This coupon has reached its maximum usage limit.')
  }
  if (coupon.applicableEvent && String(coupon.applicableEvent) !== String(event._id)) {
    throw new ApiError(400, 'This coupon does not apply to the selected event.')
  }
  if (
    !coupon.applicableEvent &&
    coupon.organizer &&
    String(coupon.organizer) !== String(event.organizer)
  ) {
    throw new ApiError(400, 'This coupon is only valid for events hosted by its issuing organizer.')
  }
  if (originalAmount < (coupon.minimumAmount || 0)) {
    throw new ApiError(
      400,
      `A minimum booking amount of ₹${coupon.minimumAmount} is required to use this coupon.`
    )
  }

  let discountAmount = 0
  if (coupon.discountType === 'percentage') {
    discountAmount = (originalAmount * coupon.discountValue) / 100
    if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) {
      discountAmount = Math.min(discountAmount, coupon.maxDiscount)
    }
  } else {
    discountAmount = coupon.discountValue
  }

  discountAmount = Math.min(originalAmount, Math.max(0, Math.round(discountAmount * 100) / 100))
  const totalAmount = Math.max(0, Math.round((originalAmount - discountAmount) * 100) / 100)

  return { discountAmount, totalAmount }
}

export const createBooking = asyncHandler(async (req, res) => {
  const { eventId, quantity = 1, ticketTier = 'General admission', couponCode } = req.body
  const safeQuantity = parseInt(String(quantity), 10)
  const safeTier = ticketTier === 'VIP' ? 'VIP' : 'General admission'

  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new ApiError(400, 'Invalid event identifier.')
  }
  if (Number.isNaN(safeQuantity) || safeQuantity < 1 || safeQuantity > 20) {
    throw new ApiError(400, 'Quantity must be between 1 and 20 tickets.')
  }

  const event = await Event.findById(eventId)
  if (!event || event.status !== 'published') {
    throw new ApiError(404, 'Event is not available for booking.')
  }

  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)
  if (new Date(event.eventDate) < startOfToday) {
    throw new ApiError(400, 'Cannot book tickets for a past event.')
  }

  // Always compute price strictly from database event values
  const originalAmount = computeBaseAmount(event, safeQuantity, safeTier)
  let discountAmount = 0
  let totalAmount = originalAmount
  let appliedCoupon = null

  if (typeof couponCode === 'string' && couponCode.trim()) {
    const normalizedCode = couponCode.trim().toUpperCase()
    const coupon = await Coupon.findOne({ code: normalizedCode })
    const calc = evaluateCouponForOrder(coupon, event, originalAmount)
    discountAmount = calc.discountAmount
    totalAmount = calc.totalAmount
    appliedCoupon = coupon
  }

  // Atomic seat decrement prevents concurrent overselling
  const updatedEvent = await Event.findOneAndUpdate(
    {
      _id: event._id,
      status: 'published',
      availableSeats: { $gte: safeQuantity },
    },
    { $inc: { availableSeats: -safeQuantity } },
    { returnDocument: 'after' }
  )

  if (!updatedEvent) {
    throw new ApiError(
      409,
      'Not enough seats available for this booking. Please lower the quantity or try another event.'
    )
  }

  let reservedCoupon = null
  try {
    if (appliedCoupon) {
      // Atomic coupon usage increment prevents exceeding usageLimit under concurrency
      reservedCoupon = await Coupon.findOneAndUpdate(
        {
          _id: appliedCoupon._id,
          isActive: true,
          expiryDate: { $gt: new Date() },
          $expr: { $lt: ['$usedCount', '$usageLimit'] },
        },
        { $inc: { usedCount: 1 } },
        { returnDocument: 'after' }
      )

      if (!reservedCoupon) {
        throw new ApiError(409, 'Coupon is no longer available or has reached its usage limit.')
      }
    }

    const booking = await Booking.create({
      bookingId: generateBookingId(),
      user: req.user._id,
      event: event._id,
      ticketTier: safeTier,
      quantity: safeQuantity,
      originalAmount,
      discountAmount,
      totalAmount,
      couponCode: reservedCoupon ? reservedCoupon.code : null,
      ticketCode: generateTicketCode(),
      bookingStatus: 'confirmed',
      paymentStatus: 'demo',
      bookingDate: new Date(),
    })

    const populated = await Booking.findById(booking._id)
      .populate('event', 'title category city venue address eventDate startTime endTime ticketPrice coverImage')
      .populate('user', 'name email')
      .lean()

    return sendSuccess(
      res,
      201,
      {
        booking: populated,
        availableSeats: updatedEvent.availableSeats,
      },
      'Demo booking confirmed successfully.'
    )
  } catch (err) {
    // Roll back atomic inventory and coupon reservation on any downstream error
    await Event.findByIdAndUpdate(event._id, { $inc: { availableSeats: safeQuantity } })
    if (reservedCoupon) {
      await Coupon.findOneAndUpdate(
        { _id: reservedCoupon._id, usedCount: { $gt: 0 } },
        { $inc: { usedCount: -1 } }
      )
    }
    throw err
  }
})

export const getMyBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ user: req.user._id })
    .populate(
      'event',
      'title category city venue address eventDate startTime endTime ticketPrice coverImage status'
    )
    .sort({ bookingDate: -1 })
    .lean()

  return sendSuccess(res, 200, { bookings }, 'Bookings fetched.')
})

export const getBookingById = asyncHandler(async (req, res) => {
  const { id } = req.params
  const query = mongoose.Types.ObjectId.isValid(id)
    ? { $or: [{ _id: id }, { bookingId: id.toUpperCase() }] }
    : { bookingId: String(id).toUpperCase() }

  const booking = await Booking.findOne(query)
    .populate(
      'event',
      'title category city venue address eventDate startTime endTime ticketPrice coverImage organizer status'
    )
    .populate('user', 'name email phone')
    .lean()

  if (!booking) {
    throw new ApiError(404, 'Booking not found.')
  }

  const isBookingOwner = String(booking.user?._id || booking.user) === String(req.user._id)
  const isEventOrganizer =
    booking.event && String(booking.event.organizer) === String(req.user._id)
  const isAdmin = req.user.role === 'admin'

  if (!isBookingOwner && !isEventOrganizer && !isAdmin) {
    throw new ApiError(403, 'You do not have permission to view this booking.')
  }

  return sendSuccess(res, 200, { booking }, 'Booking fetched.')
})

export const cancelBooking = asyncHandler(async (req, res) => {
  const { id } = req.params
  const query = mongoose.Types.ObjectId.isValid(id)
    ? { $or: [{ _id: id }, { bookingId: id.toUpperCase() }] }
    : { bookingId: String(id).toUpperCase() }

  const existing = await Booking.findOne(query).populate('event', 'eventDate totalSeats')
  if (!existing) {
    throw new ApiError(404, 'Booking not found.')
  }

  const isOwner = String(existing.user) === String(req.user._id)
  const isAdmin = req.user.role === 'admin'
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, 'You can only cancel your own bookings.')
  }

  if (existing.bookingStatus === 'cancelled') {
    throw new ApiError(400, 'This booking has already been cancelled.')
  }

  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)
  if (existing.event && new Date(existing.event.eventDate) < startOfToday && !isAdmin) {
    throw new ApiError(400, 'Past event bookings cannot be cancelled.')
  }

  // Atomic guard ensures status flip and seat restoration happen strictly once
  const cancelled = await Booking.findOneAndUpdate(
    { _id: existing._id, bookingStatus: 'confirmed' },
    {
      $set: {
        bookingStatus: 'cancelled',
        paymentStatus: 'refunded',
      },
    },
    { returnDocument: 'after' }
  ).populate(
    'event',
    'title category city venue address eventDate startTime endTime ticketPrice coverImage'
  )

  if (!cancelled) {
    throw new ApiError(409, 'Booking was already cancelled.')
  }

  if (existing.event) {
    // Atomic seat restoration capped at totalSeats prevents race conditions under concurrent traffic
    await Event.updateOne(
      { _id: existing.event._id },
      [
        {
          $set: {
            availableSeats: {
              $min: ['$totalSeats', { $add: ['$availableSeats', existing.quantity] }],
            },
          },
        },
      ],
      { updatePipeline: true }
    )
  }

  if (existing.couponCode) {
    await Coupon.findOneAndUpdate(
      { code: existing.couponCode, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } }
    )
  }

  return sendSuccess(
    res,
    200,
    { booking: cancelled },
    'Booking cancelled and ticket inventory restored.'
  )
})

export const getOrganizerBookings = asyncHandler(async (req, res) => {
  const eventMatch = req.user.role === 'admin' ? {} : { organizer: req.user._id }
  const ownedEvents = await Event.find(eventMatch).select('_id').lean()
  const ownedEventIds = ownedEvents.map((e) => e._id)

  const filter = req.user.role === 'admin' ? {} : { event: { $in: ownedEventIds } }
  const statusParam = typeof req.query.status === 'string' ? req.query.status.trim() : ''
  if (['confirmed', 'cancelled'].includes(statusParam)) {
    filter.bookingStatus = statusParam
  }

  const bookings = await Booking.find(filter)
    .populate('event', 'title category city venue eventDate startTime ticketPrice status')
    .populate('user', 'name email phone')
    .sort({ bookingDate: -1 })
    .lean()

  const summary = bookings.reduce(
    (acc, b) => {
      acc.totalBookings += 1
      if (b.bookingStatus === 'confirmed') {
        acc.confirmedBookings += 1
        acc.totalTicketsSold += b.quantity || 0
        acc.totalRevenue += b.totalAmount || 0
      } else {
        acc.cancelledBookings += 1
      }
      return acc
    },
    {
      totalBookings: 0,
      confirmedBookings: 0,
      cancelledBookings: 0,
      totalTicketsSold: 0,
      totalRevenue: 0,
    }
  )

  return sendSuccess(res, 200, { bookings, summary }, 'Organizer bookings fetched.')
})

export const verifyTicketCode = asyncHandler(async (req, res) => {
  const rawCode = typeof req.params.ticketCode === 'string' ? req.params.ticketCode.trim() : ''
  if (!rawCode || rawCode.length > 64) {
    throw new ApiError(400, 'Please provide a valid ticket code.')
  }

  const normalizedCode = rawCode.toUpperCase()
  const booking = await Booking.findOne({ ticketCode: normalizedCode })
    .populate('event', 'title category city venue address eventDate startTime endTime status organizer')
    .populate('user', 'name email phone')
    .lean()

  if (!booking) {
    throw new ApiError(404, 'Invalid ticket code. No matching booking was found.')
  }

  const isAdmin = req.user.role === 'admin'
  const isEventOwner =
    booking.event && String(booking.event.organizer) === String(req.user._id)

  if (!isAdmin && !isEventOwner) {
    throw new ApiError(403, 'You can only verify tickets for your own events.')
  }

  if (booking.bookingStatus !== 'confirmed') {
    throw new ApiError(400, 'Ticket is invalid because this booking has been cancelled.')
  }

  if (!booking.event || booking.event.status === 'cancelled') {
    throw new ApiError(400, 'Ticket is invalid because the associated event has been cancelled.')
  }

  return sendSuccess(
    res,
    200,
    {
      valid: true,
      booking,
    },
    'Ticket verified successfully.'
  )
})
