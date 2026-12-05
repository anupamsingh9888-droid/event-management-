import mongoose from 'mongoose'
import Booking from '../models/Booking.js'
import Event from '../models/Event.js'
import Review from '../models/Review.js'
import { ApiError, asyncHandler, sendSuccess } from '../utils/ApiResponse.js'

export const getEventReviews = asyncHandler(async (req, res) => {
  const { eventId } = req.params
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new ApiError(400, 'Invalid event ID.')
  }

  const [event, reviews] = await Promise.all([
    Event.findById(eventId).select('averageRating totalReviews').lean(),
    Review.find({ event: eventId })
      .populate('user', 'name profileImage')
      .sort({ createdAt: -1 })
      .lean(),
  ])

  if (!event) {
    throw new ApiError(404, 'Event not found.')
  }

  return sendSuccess(res, 200, {
    reviews,
    summary: {
      averageRating: event.averageRating || 0,
      totalReviews: event.totalReviews || 0,
    },
  })
})

export const addReview = asyncHandler(async (req, res) => {
  const { eventId } = req.params
  const { rating, comment } = req.body

  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new ApiError(400, 'Invalid event ID.')
  }

  const event = await Event.findById(eventId)
  if (!event) {
    throw new ApiError(404, 'Event not found.')
  }

  // Only attendees with a confirmed booking for this event may review
  const confirmedBooking = await Booking.exists({
    user: req.user._id,
    event: event._id,
    bookingStatus: 'confirmed',
  })

  if (!confirmedBooking) {
    throw new ApiError(
      403,
      'Only attendees with a confirmed booking for this event can leave a review.'
    )
  }

  const existing = await Review.findOne({ user: req.user._id, event: event._id })
  if (existing) {
    throw new ApiError(409, 'You have already reviewed this event. Edit your existing review instead.')
  }

  const review = await Review.create({
    user: req.user._id,
    event: event._id,
    rating: Number(rating),
    comment: String(comment).trim(),
  })

  await Review.recalculateEventRating(event._id)

  const populated = await Review.findById(review._id).populate('user', 'name profileImage').lean()
  const updatedEvent = await Event.findById(event._id).select('averageRating totalReviews').lean()

  return sendSuccess(
    res,
    201,
    {
      review: populated,
      summary: {
        averageRating: updatedEvent?.averageRating || 0,
        totalReviews: updatedEvent?.totalReviews || 0,
      },
    },
    'Review published successfully.'
  )
})

export const updateReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params
  const { rating, comment } = req.body

  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw new ApiError(400, 'Invalid review ID.')
  }

  const review = await Review.findById(reviewId)
  if (!review) {
    throw new ApiError(404, 'Review not found.')
  }

  if (String(review.user) !== String(req.user._id)) {
    throw new ApiError(403, 'You can only edit your own reviews.')
  }

  review.rating = Number(rating)
  review.comment = String(comment).trim()
  await review.save()

  await Review.recalculateEventRating(review.event)

  const populated = await Review.findById(review._id).populate('user', 'name profileImage').lean()
  const updatedEvent = await Event.findById(review.event).select('averageRating totalReviews').lean()

  return sendSuccess(
    res,
    200,
    {
      review: populated,
      summary: {
        averageRating: updatedEvent?.averageRating || 0,
        totalReviews: updatedEvent?.totalReviews || 0,
      },
    },
    'Review updated successfully.'
  )
})

export const deleteReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params
  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw new ApiError(400, 'Invalid review ID.')
  }

  const review = await Review.findById(reviewId)
  if (!review) {
    throw new ApiError(404, 'Review not found.')
  }

  const isOwner = String(review.user) === String(req.user._id)
  const isAdmin = req.user.role === 'admin'
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, 'You can only delete your own reviews.')
  }

  const eventId = review.event
  await review.deleteOne()
  await Review.recalculateEventRating(eventId)

  const updatedEvent = await Event.findById(eventId).select('averageRating totalReviews').lean()

  return sendSuccess(
    res,
    200,
    {
      summary: {
        averageRating: updatedEvent?.averageRating || 0,
        totalReviews: updatedEvent?.totalReviews || 0,
      },
    },
    'Review deleted successfully.'
  )
})
