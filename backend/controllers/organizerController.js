import mongoose from 'mongoose'
import Booking from '../models/Booking.js'
import Event from '../models/Event.js'
import { ApiError, asyncHandler, sendSuccess } from '../utils/ApiResponse.js'
import {
  assertEventOwnership,
  createEvent,
  deleteEvent,
  getMyEvents,
  publishEvent,
  unpublishEvent,
  updateEvent,
} from './eventController.js'

export const createOrganizerEvent = createEvent
export const getOrganizerEvents = getMyEvents
export const updateOrganizerEvent = updateEvent
export const deleteOrganizerEvent = deleteEvent
export const publishOrganizerEvent = publishEvent
export const unpublishOrganizerEvent = unpublishEvent

export const getOrganizerEventById = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Event not found.')
  }

  const event = await Event.findById(id).lean()
  if (!event) {
    throw new ApiError(404, 'Event not found.')
  }

  assertEventOwnership(event, req.user)

  return sendSuccess(res, 200, {
    event: {
      ...event,
      eventTime: event.eventTime || event.startTime,
      soldSeats: Math.max(0, (event.totalSeats || 0) - (event.availableSeats || 0)),
    },
  })
})

export const getOrganizerDashboard = asyncHandler(async (req, res) => {
  const organizerFilter = req.user.role === 'admin' ? {} : { organizer: req.user._id }
  const events = await Event.find(organizerFilter).sort({ eventDate: 1 }).lean()
  const eventIds = events.map((e) => e._id)

  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  const [totalsAgg, eventWiseAgg, recentBookings] = await Promise.all([
    Booking.aggregate([
      { $match: { event: { $in: eventIds }, bookingStatus: 'confirmed' } },
      {
        $group: {
          _id: null,
          totalTicketsSold: { $sum: '$quantity' },
          totalRevenue: { $sum: '$totalAmount' },
          confirmedBookings: { $sum: 1 },
          uniqueAttendees: { $addToSet: '$user' },
        },
      },
    ]),
    Booking.aggregate([
      { $match: { event: { $in: eventIds }, bookingStatus: 'confirmed' } },
      {
        $group: {
          _id: '$event',
          tickets: { $sum: '$quantity' },
          revenue: { $sum: '$totalAmount' },
          bookings: { $sum: 1 },
        },
      },
    ]),
    Booking.find({ event: { $in: eventIds } })
      .populate('event', 'title eventDate venue city')
      .populate('user', 'name email')
      .sort({ bookingDate: -1 })
      .limit(8)
      .lean(),
  ])

  const totals = totalsAgg[0] || {
    totalTicketsSold: 0,
    totalRevenue: 0,
    confirmedBookings: 0,
    uniqueAttendees: [],
  }

  const salesMap = new Map(eventWiseAgg.map((row) => [String(row._id), row]))
  const eventWiseSales = events.map((ev) => {
    const stat = salesMap.get(String(ev._id)) || { tickets: 0, revenue: 0, bookings: 0 }
    return {
      eventId: String(ev._id),
      event: ev.title,
      tickets: stat.tickets,
      revenue: stat.revenue,
      bookings: stat.bookings,
      totalSeats: ev.totalSeats,
      availableSeats: ev.availableSeats,
    }
  })

  const upcomingEvents = events.filter(
    (e) => e.status === 'published' && new Date(e.eventDate) >= startOfToday
  )

  return sendSuccess(
    res,
    200,
    {
      stats: {
        totalEvents: events.length,
        publishedEvents: events.filter((e) => e.status === 'published').length,
        draftEvents: events.filter((e) => e.status === 'draft').length,
        totalTicketsSold: totals.totalTicketsSold,
        totalAttendees: totals.uniqueAttendees.length,
        confirmedBookings: totals.confirmedBookings,
        totalRevenue: totals.totalRevenue,
        upcomingEventsCount: upcomingEvents.length,
      },
      upcomingEvents: upcomingEvents.slice(0, 5),
      recentBookings,
      eventWiseSales,
    },
    'Organizer dashboard loaded.'
  )
})

export const getOrganizerAnalytics = asyncHandler(async (req, res) => {
  const organizerFilter = req.user.role === 'admin' ? {} : { organizer: req.user._id }
  const events = await Event.find(organizerFilter).select('_id title totalSeats availableSeats').lean()
  const eventIds = events.map((e) => e._id)

  const [monthlyRevenue, eventWiseRaw] = await Promise.all([
    Booking.aggregate([
      { $match: { event: { $in: eventIds }, bookingStatus: 'confirmed' } },
      {
        $group: {
          _id: {
            year: { $year: '$bookingDate' },
            month: { $month: '$bookingDate' },
          },
          revenue: { $sum: '$totalAmount' },
          ticketsSold: { $sum: '$quantity' },
          bookings: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    Booking.aggregate([
      { $match: { event: { $in: eventIds }, bookingStatus: 'confirmed' } },
      {
        $group: {
          _id: '$event',
          ticketsSold: { $sum: '$quantity' },
          revenue: { $sum: '$totalAmount' },
        },
      },
    ]),
  ])

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const formattedMonthly = monthlyRevenue.map((row) => ({
    month: `${monthNames[(row._id.month || 1) - 1]} ${row._id.year}`,
    revenue: row.revenue,
    ticketsSold: row.ticketsSold,
    bookings: row.bookings,
  }))

  const eventMap = new Map(eventWiseRaw.map((r) => [String(r._id), r]))
  const eventWiseSales = events.map((ev) => {
    const stat = eventMap.get(String(ev._id)) || { ticketsSold: 0, revenue: 0 }
    return {
      eventId: String(ev._id),
      event: ev.title,
      ticketsSold: stat.ticketsSold,
      revenue: stat.revenue,
    }
  })

  return sendSuccess(
    res,
    200,
    {
      monthlyRevenue: formattedMonthly,
      eventWiseSales,
    },
    'Organizer analytics loaded.'
  )
})

export const getEventAttendees = asyncHandler(async (req, res) => {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Event not found.')
  }

  const event = await Event.findById(id).lean()
  if (!event) {
    throw new ApiError(404, 'Event not found.')
  }

  assertEventOwnership(event, req.user)

  const bookings = await Booking.find({ event: event._id })
    .populate('user', 'name email phone profileImage')
    .sort({ bookingDate: -1 })
    .lean()

  return sendSuccess(
    res,
    200,
    {
      event,
      attendees: bookings,
    },
    'Event attendees fetched.'
  )
})
