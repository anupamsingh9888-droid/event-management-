import mongoose from 'mongoose'
import Booking from '../models/Booking.js'
import Coupon from '../models/Coupon.js'
import Event, { EVENT_CATEGORIES } from '../models/Event.js'
import Favorite from '../models/Favorite.js'
import Review from '../models/Review.js'
import {
  buildUploadPublicPath,
  cleanupUploadedRequestFile,
  safeDeleteUploadedFile,
} from '../middleware/uploadMiddleware.js'
import { ApiError, asyncHandler, sendSuccess } from '../utils/ApiResponse.js'

const CATEGORY_ALIASES = new Map([
  ['concert', 'Concerts'],
  ['concerts', 'Concerts'],
  ['music', 'Concerts'],
  ['tech', 'Technology'],
  ['technology', 'Technology'],
  ['sport', 'Sports'],
  ['sports', 'Sports'],
  ['food', 'Food'],
  ['workshop', 'Workshops'],
  ['workshops', 'Workshops'],
  ['festival', 'Festivals'],
  ['festivals', 'Festivals'],
])

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function normalizeQueryString(raw, maxLen = 120) {
  if (typeof raw !== 'string') return ''
  return raw.trim().slice(0, maxLen)
}

function resolveCategoryFilter(rawCategory) {
  const cleaned = normalizeQueryString(rawCategory, 60)
  if (!cleaned) return null
  const exact = EVENT_CATEGORIES.find((c) => c.toLowerCase() === cleaned.toLowerCase())
  if (exact) return exact
  const alias = CATEGORY_ALIASES.get(cleaned.toLowerCase())
  if (alias) return alias
  // Return raw value so unknown categories match 0 events rather than silently returning all events
  return cleaned
}

export function parseTags(rawTags) {
  if (Array.isArray(rawTags)) {
    return rawTags
      .map((t) => String(t).trim())
      .filter(Boolean)
      .slice(0, 12)
  }
  if (typeof rawTags === 'string' && rawTags.trim()) {
    return rawTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 12)
  }
  return []
}

export function assertEventOwnership(event, user) {
  if (user.role === 'admin') return
  const ownerId = event.organizer?._id || event.organizer
  if (String(ownerId) !== String(user._id)) {
    throw new ApiError(403, 'You do not have permission to manage another organizer’s event.')
  }
}

function serializeEvent(ev) {
  const plain = typeof ev.toObject === 'function' ? ev.toObject() : ev
  return {
    ...plain,
    eventTime: plain.eventTime || plain.startTime,
    soldSeats: Math.max(0, (plain.totalSeats || 0) - (plain.availableSeats || 0)),
  }
}

function buildPaginationMeta(totalEvents, currentPage, limit) {
  const totalPages = totalEvents === 0 ? 0 : Math.ceil(totalEvents / limit)
  return {
    currentPage,
    totalPages,
    totalEvents,
    hasNextPage: currentPage < totalPages,
    hasPreviousPage: currentPage > 1 && totalPages > 0,
    // Backward-compatible aliases consumed by existing frontend
    page: currentPage,
    limit,
    total: totalEvents,
  }
}

function validateEventCompletenessForPublish(event) {
  const missing = []
  if (!event.title || String(event.title).trim().length < 3) {
    missing.push({ field: 'title', message: 'Title must be at least 3 characters.' })
  }
  if (!event.description || String(event.description).trim().length < 10) {
    missing.push({ field: 'description', message: 'Description must be at least 10 characters.' })
  }
  if (!event.category || !EVENT_CATEGORIES.includes(event.category)) {
    missing.push({ field: 'category', message: 'A valid category is required.' })
  }
  if (!event.venue || String(event.venue).trim().length < 2) {
    missing.push({ field: 'venue', message: 'Venue is required.' })
  }
  if (!event.city || String(event.city).trim().length < 2) {
    missing.push({ field: 'city', message: 'City is required.' })
  }
  const parsedDate = event.eventDate ? new Date(event.eventDate) : null
  if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
    missing.push({ field: 'eventDate', message: 'A valid event date is required.' })
  } else {
    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)
    if (parsedDate < startOfToday) {
      missing.push({ field: 'eventDate', message: 'Event date cannot be in the past when publishing.' })
    }
  }
  if (!event.startTime || !String(event.startTime).trim()) {
    missing.push({ field: 'startTime', message: 'Event time is required.' })
  }
  if (typeof event.ticketPrice !== 'number' || Number.isNaN(event.ticketPrice) || event.ticketPrice < 0) {
    missing.push({ field: 'ticketPrice', message: 'Ticket price cannot be negative.' })
  }
  if (!Number.isInteger(event.totalSeats) || event.totalSeats < 1) {
    missing.push({ field: 'totalSeats', message: 'Total seats must be greater than zero.' })
  }
  if (
    !Number.isInteger(event.availableSeats) ||
    event.availableSeats < 0 ||
    event.availableSeats > event.totalSeats
  ) {
    missing.push({ field: 'availableSeats', message: 'Available seats must be between 0 and total seats.' })
  }
  if (!event.coverImage || !String(event.coverImage).trim()) {
    missing.push({ field: 'coverImage', message: 'A cover image path is required before publishing.' })
  }

  if (missing.length > 0) {
    throw new ApiError(
      400,
      `Cannot publish incomplete event: ${missing[0].message}`,
      missing
    )
  }
}

function buildPublicEventQuery(queryParams) {
  const filter = { status: 'published' }

  const search = normalizeQueryString(queryParams.search, 120)
  const q = normalizeQueryString(queryParams.q, 120)
  const searchTerm = search || q
  if (searchTerm) {
    const safeRegex = new RegExp(escapeRegex(searchTerm), 'i')
    filter.$or = [
      { title: safeRegex },
      { description: safeRegex },
      { venue: safeRegex },
      { city: safeRegex },
      { category: safeRegex },
      { tags: safeRegex },
    ]
  }

  const category = resolveCategoryFilter(queryParams.category)
  if (category) {
    filter.category = category
  }

  const city = normalizeQueryString(queryParams.city, 100)
  if (city) {
    filter.city = new RegExp(escapeRegex(city), 'i')
  }

  const singleDate = normalizeQueryString(queryParams.date, 40)
  if (singleDate) {
    const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(singleDate)
    if (isoDateMatch) {
      const year = Number(isoDateMatch[1])
      const month = Number(isoDateMatch[2]) - 1
      const day = Number(isoDateMatch[3])
      filter.eventDate = {
        $gte: new Date(Date.UTC(year, month, day, 0, 0, 0, 0)),
        $lte: new Date(Date.UTC(year, month, day, 23, 59, 59, 999)),
      }
    } else {
      const parsed = new Date(singleDate)
      if (!Number.isNaN(parsed.getTime())) {
        const start = new Date(parsed)
        start.setUTCHours(0, 0, 0, 0)
        const end = new Date(parsed)
        end.setUTCHours(23, 59, 59, 999)
        filter.eventDate = { $gte: start, $lte: end }
      }
    }
  } else {
    const dateRange = {}
    const fromStr = normalizeQueryString(queryParams.fromDate, 40)
    const toStr = normalizeQueryString(queryParams.toDate, 40)
    if (fromStr) {
      const from = new Date(fromStr)
      if (!Number.isNaN(from.getTime())) dateRange.$gte = from
    }
    if (toStr) {
      const to = new Date(toStr)
      if (!Number.isNaN(to.getTime())) dateRange.$lte = to
    }
    if (Object.keys(dateRange).length > 0) {
      filter.eventDate = dateRange
    }
  }

  const priceRange = {}
  if (typeof queryParams.minPrice === 'string' && queryParams.minPrice.trim() !== '') {
    const minPrice = Number(queryParams.minPrice)
    if (!Number.isNaN(minPrice) && minPrice >= 0) {
      priceRange.$gte = minPrice
    }
  }
  if (typeof queryParams.maxPrice === 'string' && queryParams.maxPrice.trim() !== '') {
    const maxPrice = Number(queryParams.maxPrice)
    if (!Number.isNaN(maxPrice) && maxPrice >= 0) {
      priceRange.$lte = maxPrice
    }
  }
  if (Object.keys(priceRange).length > 0) {
    filter.ticketPrice = priceRange
  }

  return filter
}

export const getEvents = asyncHandler(async (req, res) => {
  const filter = buildPublicEventQuery(req.query)
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1)
  const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '12'), 10) || 12))
  const skip = (page - 1) * limit
  const sortKey =
    normalizeQueryString(req.query.sortBy, 30) ||
    normalizeQueryString(req.query.sort, 30) ||
    'date'

  if (sortKey === 'popularity') {
    const [total, items] = await Promise.all([
      Event.countDocuments(filter),
      Event.aggregate([
        { $match: filter },
        {
          $addFields: {
            soldSeats: { $subtract: ['$totalSeats', '$availableSeats'] },
            eventTime: '$startTime',
          },
        },
        { $sort: { soldSeats: -1, averageRating: -1, eventDate: 1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: 'users',
            localField: 'organizer',
            foreignField: '_id',
            as: 'organizerDoc',
            pipeline: [{ $project: { name: 1, profileImage: 1 } }],
          },
        },
        {
          $addFields: {
            organizer: { $arrayElemAt: ['$organizerDoc', 0] },
          },
        },
        { $project: { organizerDoc: 0 } },
      ]),
    ])

    return sendSuccess(res, 200, {
      events: items,
      pagination: buildPaginationMeta(total, page, limit),
    })
  }

  let sortOption = { eventDate: 1, createdAt: -1 }
  if (sortKey === 'newest') sortOption = { createdAt: -1 }
  else if (sortKey === 'date_desc') sortOption = { eventDate: -1 }
  else if (sortKey === 'price' || sortKey === 'price_asc') sortOption = { ticketPrice: 1, eventDate: 1 }
  else if (sortKey === 'price_desc') sortOption = { ticketPrice: -1, eventDate: 1 }

  const [total, events] = await Promise.all([
    Event.countDocuments(filter),
    Event.find(filter)
      .populate('organizer', 'name profileImage')
      .sort(sortOption)
      .skip(skip)
      .limit(limit)
      .lean(),
  ])

  const enriched = events.map((ev) => serializeEvent(ev))

  return sendSuccess(res, 200, {
    events: enriched,
    pagination: buildPaginationMeta(total, page, limit),
  })
})

export const searchEvents = getEvents

export const getFeaturedEvents = asyncHandler(async (_req, res) => {
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  const events = await Event.aggregate([
    {
      $match: {
        status: 'published',
        eventDate: { $gte: startOfToday },
      },
    },
    {
      $addFields: {
        soldSeats: { $subtract: ['$totalSeats', '$availableSeats'] },
        eventTime: '$startTime',
      },
    },
    { $sort: { averageRating: -1, soldSeats: -1, eventDate: 1 } },
    { $limit: 6 },
    {
      $lookup: {
        from: 'users',
        localField: 'organizer',
        foreignField: '_id',
        as: 'organizerDoc',
        pipeline: [{ $project: { name: 1, profileImage: 1 } }],
      },
    },
    {
      $addFields: {
        organizer: { $arrayElemAt: ['$organizerDoc', 0] },
      },
    },
    { $project: { organizerDoc: 0 } },
  ])

  return sendSuccess(res, 200, { events }, 'Featured events fetched.')
})

export const getCategories = asyncHandler(async (_req, res) => {
  const counts = await Event.aggregate([
    { $match: { status: 'published' } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
  ])

  const countMap = new Map(counts.map((c) => [c._id, c.count]))
  const categories = EVENT_CATEGORIES.map((name) => ({
    name,
    count: countMap.get(name) || 0,
  }))

  return sendSuccess(res, 200, { categories }, 'Categories fetched.')
})

export const getEventById = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Event not found.')
  }

  const event = await Event.findById(id).populate('organizer', 'name profileImage').lean()
  if (!event) {
    throw new ApiError(404, 'Event not found.')
  }

  const isOwner = req.user && String(event.organizer?._id || event.organizer) === String(req.user._id)
  const isAdmin = req.user?.role === 'admin'

  if (event.status !== 'published' && !isOwner && !isAdmin) {
    throw new ApiError(404, 'Event not found.')
  }

  let isFavorited = false
  let canReview = false
  let userReview = null

  if (req.user) {
    const [fav, confirmedBooking, existingReview] = await Promise.all([
      Favorite.exists({ user: req.user._id, event: event._id }),
      Booking.exists({ user: req.user._id, event: event._id, bookingStatus: 'confirmed' }),
      Review.findOne({ user: req.user._id, event: event._id }).lean(),
    ])
    isFavorited = Boolean(fav)
    canReview = Boolean(confirmedBooking)
    userReview = existingReview
  }

  return sendSuccess(res, 200, {
    event: serializeEvent(event),
    isFavorited,
    canReview,
    userReview,
  })
})

export const createEvent = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    category,
    venue,
    city,
    address = '',
    eventDate,
    startTime,
    eventTime,
    endTime = '21:00',
    ticketPrice,
    totalSeats,
    availableSeats,
    tags,
    status = 'published',
  } = req.body

  const parsedSeats = parseInt(String(totalSeats), 10)
  const parsedAvailableSeats =
    availableSeats !== undefined && availableSeats !== ''
      ? parseInt(String(availableSeats), 10)
      : parsedSeats
  const parsedPrice = Number(ticketPrice)
  const resolvedTime = String(startTime || eventTime || '').trim()

  if (parsedAvailableSeats > parsedSeats || parsedAvailableSeats < 0) {
    cleanupUploadedRequestFile(req)
    throw new ApiError(400, 'Available seats must be between 0 and total seats.')
  }

  const coverImage = req.file
    ? buildUploadPublicPath(req.file.filename)
    : typeof req.body.coverImage === 'string' && req.body.coverImage.trim()
      ? req.body.coverImage.trim()
      : '/sunset.png'

  const resolvedStatus = ['draft', 'published'].includes(status) ? status : 'published'

  const payload = {
    title: String(title).trim(),
    description: String(description).trim(),
    category: String(category).trim(),
    coverImage,
    organizer: req.user._id,
    venue: String(venue).trim(),
    city: String(city).trim(),
    address: String(address || '').trim(),
    eventDate: new Date(eventDate),
    startTime: resolvedTime,
    endTime: String(endTime || '21:00').trim(),
    ticketPrice: parsedPrice,
    totalSeats: parsedSeats,
    availableSeats: parsedAvailableSeats,
    tags: parseTags(tags),
    status: resolvedStatus,
  }

  if (resolvedStatus === 'published') {
    try {
      validateEventCompletenessForPublish(payload)
    } catch (err) {
      cleanupUploadedRequestFile(req)
      throw err
    }
  }

  let event
  try {
    event = await Event.create(payload)
  } catch (err) {
    cleanupUploadedRequestFile(req)
    throw err
  }

  return sendSuccess(res, 201, { event: serializeEvent(event) }, 'Event created successfully.')
})

export const getMyEvents = asyncHandler(async (req, res) => {
  const match =
    req.user.role === 'admin' && req.query.mine !== 'true'
      ? {}
      : { organizer: req.user._id }

  const statusFilter = normalizeQueryString(req.query.status, 30)
  if (['draft', 'published', 'cancelled', 'completed'].includes(statusFilter)) {
    match.status = statusFilter
  }

  const search = normalizeQueryString(req.query.search, 120)
  if (search) {
    const safeRegex = new RegExp(escapeRegex(search), 'i')
    match.$or = [{ title: safeRegex }, { city: safeRegex }, { venue: safeRegex }]
  }

  const hasPagination = req.query.page !== undefined || req.query.limit !== undefined
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1)
  const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20))
  const skip = (page - 1) * limit

  const query = Event.find(match).populate('organizer', 'name profileImage').sort({ createdAt: -1 })
  if (hasPagination) {
    query.skip(skip).limit(limit)
  }

  const [total, events] = await Promise.all([Event.countDocuments(match), query.lean()])
  const eventIds = events.map((e) => e._id)

  const bookingStats = await Booking.aggregate([
    { $match: { event: { $in: eventIds }, bookingStatus: 'confirmed' } },
    {
      $group: {
        _id: '$event',
        ticketsSold: { $sum: '$quantity' },
        revenue: { $sum: '$totalAmount' },
        bookingsCount: { $sum: 1 },
      },
    },
  ])

  const statsMap = new Map(bookingStats.map((s) => [String(s._id), s]))
  const enriched = events.map((e) => {
    const stat = statsMap.get(String(e._id)) || { ticketsSold: 0, revenue: 0, bookingsCount: 0 }
    return {
      ...serializeEvent(e),
      ticketsSold: stat.ticketsSold,
      revenue: stat.revenue,
      bookingsCount: stat.bookingsCount,
    }
  })

  return sendSuccess(
    res,
    200,
    {
      events: enriched,
      pagination: buildPaginationMeta(total, page, hasPagination ? limit : Math.max(total, 1)),
    },
    'Organizer events fetched.'
  )
})

export const updateEvent = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    cleanupUploadedRequestFile(req)
    throw new ApiError(404, 'Event not found.')
  }

  const event = await Event.findById(id)
  if (!event) {
    cleanupUploadedRequestFile(req)
    throw new ApiError(404, 'Event not found.')
  }

  try {
    assertEventOwnership(event, req.user)
  } catch (err) {
    cleanupUploadedRequestFile(req)
    throw err
  }

  const soldSeats = Math.max(0, event.totalSeats - event.availableSeats)

  if (req.body.totalSeats !== undefined && req.body.totalSeats !== '') {
    const nextTotalSeats = parseInt(String(req.body.totalSeats), 10)
    if (Number.isNaN(nextTotalSeats) || nextTotalSeats < 1) {
      cleanupUploadedRequestFile(req)
      throw new ApiError(400, 'Total seats must be greater than zero.')
    }
    if (nextTotalSeats < soldSeats) {
      cleanupUploadedRequestFile(req)
      throw new ApiError(
        400,
        `Total seats cannot be less than already booked seats (${soldSeats}).`
      )
    }
    event.totalSeats = nextTotalSeats
    if (req.body.availableSeats === undefined || req.body.availableSeats === '') {
      event.availableSeats = nextTotalSeats - soldSeats
    }
  }

  if (req.body.availableSeats !== undefined && req.body.availableSeats !== '') {
    const nextAvailable = parseInt(String(req.body.availableSeats), 10)
    if (Number.isNaN(nextAvailable) || nextAvailable < 0 || nextAvailable > event.totalSeats) {
      cleanupUploadedRequestFile(req)
      throw new ApiError(400, 'Available seats must be between 0 and total seats.')
    }
    event.availableSeats = nextAvailable
  }

  const textFields = ['title', 'description', 'category', 'venue', 'city', 'address', 'endTime', 'status']
  for (const field of textFields) {
    if (req.body[field] !== undefined && req.body[field] !== '') {
      event[field] = String(req.body[field]).trim()
    }
  }

  const incomingTime = req.body.startTime ?? req.body.eventTime
  if (incomingTime !== undefined && String(incomingTime).trim() !== '') {
    event.startTime = String(incomingTime).trim()
  }

  if (req.body.eventDate) {
    const parsedDate = new Date(req.body.eventDate)
    if (Number.isNaN(parsedDate.getTime())) {
      cleanupUploadedRequestFile(req)
      throw new ApiError(400, 'Invalid event date.')
    }
    event.eventDate = parsedDate
  }

  if (req.body.ticketPrice !== undefined && req.body.ticketPrice !== '') {
    const price = Number(req.body.ticketPrice)
    if (Number.isNaN(price) || price < 0) {
      cleanupUploadedRequestFile(req)
      throw new ApiError(400, 'Ticket price cannot be negative.')
    }
    event.ticketPrice = price
  }

  if (req.body.tags !== undefined) {
    event.tags = parseTags(req.body.tags)
  }

  let oldImageToDelete = null
  if (req.file) {
    oldImageToDelete = event.coverImage
    event.coverImage = buildUploadPublicPath(req.file.filename)
  } else if (typeof req.body.coverImage === 'string' && req.body.coverImage.trim()) {
    event.coverImage = req.body.coverImage.trim()
  }

  if (req.body.status === 'published') {
    try {
      validateEventCompletenessForPublish(event)
    } catch (err) {
      cleanupUploadedRequestFile(req)
      throw err
    }
  }

  try {
    await event.save()
  } catch (err) {
    cleanupUploadedRequestFile(req)
    throw err
  }

  if (oldImageToDelete) {
    safeDeleteUploadedFile(oldImageToDelete)
  }

  return sendSuccess(res, 200, { event: serializeEvent(event) }, 'Event updated successfully.')
})

export const deleteEvent = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Event not found.')
  }

  const event = await Event.findById(id)
  if (!event) {
    throw new ApiError(404, 'Event not found.')
  }

  assertEventOwnership(event, req.user)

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

  return sendSuccess(
    res,
    200,
    null,
    'Event deleted and any active reservations have been cancelled.'
  )
})

export const publishEvent = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Event not found.')
  }

  const event = await Event.findById(id)
  if (!event) {
    throw new ApiError(404, 'Event not found.')
  }

  assertEventOwnership(event, req.user)

  if (event.status === 'completed') {
    throw new ApiError(400, 'Completed events cannot be re-published.')
  }

  validateEventCompletenessForPublish(event)

  event.status = 'published'
  await event.save()

  return sendSuccess(res, 200, { event: serializeEvent(event) }, 'Event published successfully.')
})

export const unpublishEvent = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Event not found.')
  }

  const event = await Event.findById(id)
  if (!event) {
    throw new ApiError(404, 'Event not found.')
  }

  assertEventOwnership(event, req.user)

  if (event.status === 'completed') {
    throw new ApiError(400, 'Completed events cannot be unpublished.')
  }

  event.status = 'draft'
  await event.save()

  return sendSuccess(res, 200, { event: serializeEvent(event) }, 'Event unpublished successfully.')
})
