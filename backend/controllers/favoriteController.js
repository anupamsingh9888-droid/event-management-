import mongoose from 'mongoose'
import Event from '../models/Event.js'
import Favorite from '../models/Favorite.js'
import { ApiError, asyncHandler, sendSuccess } from '../utils/ApiResponse.js'

export const addFavorite = asyncHandler(async (req, res) => {
  const { eventId } = req.params
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new ApiError(400, 'Invalid event ID.')
  }

  const event = await Event.findById(eventId)
  if (!event || event.status !== 'published') {
    throw new ApiError(404, 'Event not found.')
  }

  const favorite = await Favorite.findOneAndUpdate(
    { user: req.user._id, event: event._id },
    { $setOnInsert: { user: req.user._id, event: event._id } },
    { upsert: true, returnDocument: 'after' }
  )

  return sendSuccess(res, 201, { favorite, favorited: true }, 'Event added to favourites.')
})

export const removeFavorite = asyncHandler(async (req, res) => {
  const { eventId } = req.params
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new ApiError(400, 'Invalid event ID.')
  }

  await Favorite.deleteOne({ user: req.user._id, event: eventId })
  return sendSuccess(res, 200, { favorited: false }, 'Event removed from favourites.')
})

export const getFavorites = asyncHandler(async (req, res) => {
  const records = await Favorite.find({ user: req.user._id })
    .populate({
      path: 'event',
      populate: { path: 'organizer', select: 'name profileImage' },
    })
    .sort({ createdAt: -1 })
    .lean()

  const valid = records.filter((r) => r.event && r.event.status === 'published')
  const events = valid.map((r) => ({
    ...r.event,
    soldSeats: Math.max(0, (r.event.totalSeats || 0) - (r.event.availableSeats || 0)),
  }))

  return sendSuccess(
    res,
    200,
    {
      favorites: events,
      eventIds: events.map((e) => String(e._id)),
    },
    'Favourites fetched.'
  )
})

export const checkFavorite = asyncHandler(async (req, res) => {
  const { eventId } = req.params
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new ApiError(400, 'Invalid event ID.')
  }

  const exists = await Favorite.exists({ user: req.user._id, event: eventId })
  return sendSuccess(res, 200, { favorited: Boolean(exists) })
})
