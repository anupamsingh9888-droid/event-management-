import mongoose from 'mongoose'
import Coupon from '../models/Coupon.js'
import Event from '../models/Event.js'
import { ApiError, asyncHandler, sendSuccess } from '../utils/ApiResponse.js'
import { computeBaseAmount, evaluateCouponForOrder } from './bookingController.js'

export const validateCoupon = asyncHandler(async (req, res) => {
  const { code, eventId, quantity = 1, ticketTier = 'General admission' } = req.body
  const safeQuantity = Math.max(1, Math.min(20, parseInt(String(quantity), 10) || 1))
  const safeTier = ticketTier === 'VIP' ? 'VIP' : 'General admission'

  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new ApiError(400, 'Invalid event ID.')
  }

  const event = await Event.findById(eventId)
  if (!event || event.status !== 'published') {
    throw new ApiError(404, 'Event not found.')
  }

  const normalizedCode = String(code).trim().toUpperCase()
  const coupon = await Coupon.findOne({ code: normalizedCode })
  const originalAmount = computeBaseAmount(event, safeQuantity, safeTier)
  const { discountAmount, totalAmount } = evaluateCouponForOrder(coupon, event, originalAmount)

  return sendSuccess(
    res,
    200,
    {
      valid: true,
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        maxDiscount: coupon.maxDiscount,
        minimumAmount: coupon.minimumAmount,
        expiryDate: coupon.expiryDate,
      },
      originalAmount,
      discountAmount,
      totalAmount,
    },
    `Coupon ${coupon.code} applied!`
  )
})

export const createCoupon = asyncHandler(async (req, res) => {
  const {
    code,
    discountType,
    discountValue,
    maxDiscount,
    minimumAmount,
    minimumOrderAmount,
    usageLimit,
    expiryDate,
    isActive = true,
    applicableEvent,
  } = req.body

  const parsedExpiry = new Date(expiryDate)
  if (Number.isNaN(parsedExpiry.getTime()) || parsedExpiry <= new Date()) {
    throw new ApiError(400, 'Expiry date must be in the future.')
  }

  let scopedEventId = null
  if (applicableEvent) {
    if (!mongoose.Types.ObjectId.isValid(applicableEvent)) {
      throw new ApiError(400, 'Invalid applicable event ID.')
    }
    const event = await Event.findById(applicableEvent)
    if (!event) {
      throw new ApiError(404, 'Applicable event not found.')
    }
    if (req.user.role !== 'admin' && String(event.organizer) !== String(req.user._id)) {
      throw new ApiError(403, 'You can only attach coupons to your own events.')
    }
    scopedEventId = event._id
  }

  const normalizedCode = String(code).trim().toUpperCase()
  const existing = await Coupon.findOne({ code: normalizedCode })
  if (existing) {
    throw new ApiError(409, `Coupon code "${normalizedCode}" already exists.`)
  }

  const resolvedMinAmount = Number(
    minimumOrderAmount !== undefined && minimumOrderAmount !== ''
      ? minimumOrderAmount
      : minimumAmount || 0
  )

  // Global coupons created by an admin without an applicableEvent apply platform-wide
  const couponOrganizer = req.user.role === 'admin' && !scopedEventId ? null : req.user._id

  const coupon = await Coupon.create({
    code: normalizedCode,
    organizer: couponOrganizer,
    discountType,
    discountValue: Number(discountValue),
    maxDiscount:
      maxDiscount !== undefined && maxDiscount !== '' && maxDiscount !== null
        ? Number(maxDiscount)
        : null,
    minimumAmount: resolvedMinAmount,
    usageLimit: parseInt(String(usageLimit), 10),
    expiryDate: parsedExpiry,
    isActive: Boolean(isActive),
    applicableEvent: scopedEventId,
  })

  const populated = await Coupon.findById(coupon._id).populate('applicableEvent', 'title').lean()
  return sendSuccess(res, 201, { coupon: populated }, 'Coupon created successfully.')
})

export const getOrganizerCoupons = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { organizer: req.user._id }
  const coupons = await Coupon.find(filter)
    .populate('applicableEvent', 'title')
    .sort({ createdAt: -1 })
    .lean()

  return sendSuccess(res, 200, { coupons }, 'Coupons fetched.')
})

export const updateCoupon = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid coupon ID.')
  }

  const coupon = await Coupon.findById(id)
  if (!coupon) {
    throw new ApiError(404, 'Coupon not found.')
  }

  if (req.user.role !== 'admin' && String(coupon.organizer) !== String(req.user._id)) {
    throw new ApiError(403, 'You can only modify your own coupons.')
  }

  const allowed = [
    'discountType',
    'discountValue',
    'maxDiscount',
    'minimumAmount',
    'usageLimit',
    'expiryDate',
    'isActive',
  ]

  for (const field of allowed) {
    if (req.body[field] !== undefined) {
      if (field === 'expiryDate') {
        const d = new Date(req.body.expiryDate)
        if (Number.isNaN(d.getTime())) throw new ApiError(400, 'Invalid expiry date.')
        coupon.expiryDate = d
      } else if (field === 'maxDiscount') {
        coupon.maxDiscount =
          req.body.maxDiscount === '' || req.body.maxDiscount === null
            ? null
            : Number(req.body.maxDiscount)
      } else if (field === 'usageLimit') {
        const lim = parseInt(String(req.body.usageLimit), 10)
        if (Number.isNaN(lim) || lim < coupon.usedCount) {
          throw new ApiError(400, `Usage limit cannot be lower than current usage (${coupon.usedCount}).`)
        }
        coupon.usageLimit = lim
      } else if (field === 'isActive') {
        coupon.isActive = Boolean(req.body.isActive)
      } else if (field === 'discountValue' || field === 'minimumAmount') {
        coupon[field] = Number(req.body[field])
      } else {
        coupon[field] = req.body[field]
      }
    }
  }

  if (req.body.minimumOrderAmount !== undefined && req.body.minimumOrderAmount !== '') {
    coupon.minimumAmount = Number(req.body.minimumOrderAmount)
  }

  if (coupon.discountType === 'percentage' && coupon.discountValue > 100) {
    throw new ApiError(400, 'Percentage discount cannot exceed 100%.')
  }

  if (req.body.applicableEvent !== undefined) {
    if (!req.body.applicableEvent) {
      coupon.applicableEvent = null
    } else {
      if (!mongoose.Types.ObjectId.isValid(req.body.applicableEvent)) {
        throw new ApiError(400, 'Invalid applicable event ID.')
      }
      const event = await Event.findById(req.body.applicableEvent)
      if (!event) throw new ApiError(404, 'Applicable event not found.')
      if (req.user.role !== 'admin' && String(event.organizer) !== String(req.user._id)) {
        throw new ApiError(403, 'You can only attach coupons to your own events.')
      }
      coupon.applicableEvent = event._id
    }
  }

  await coupon.save()
  const populated = await Coupon.findById(coupon._id).populate('applicableEvent', 'title').lean()

  return sendSuccess(res, 200, { coupon: populated }, 'Coupon updated successfully.')
})

export const deleteCoupon = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid coupon ID.')
  }

  const coupon = await Coupon.findById(id)
  if (!coupon) {
    throw new ApiError(404, 'Coupon not found.')
  }

  if (req.user.role !== 'admin' && String(coupon.organizer) !== String(req.user._id)) {
    throw new ApiError(403, 'You can only delete your own coupons.')
  }

  await coupon.deleteOne()
  return sendSuccess(res, 200, null, 'Coupon deleted successfully.')
})
