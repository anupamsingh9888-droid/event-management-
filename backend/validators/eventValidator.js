import { body } from 'express-validator'
import { EVENT_CATEGORIES } from '../models/Event.js'

function isValidEventDate(value) {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Please provide a valid event date.')
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (parsed < today) {
    throw new Error('Event date cannot be in the past.')
  }
  return true
}

function isSafeCoverImageString(value) {
  if (value === undefined || value === null || value === '') return true
  if (typeof value !== 'string') {
    throw new Error('Cover image path must be a string.')
  }
  const trimmed = value.trim()
  if (/^data:/i.test(trimmed) || /^javascript:/i.test(trimmed)) {
    throw new Error('Direct binary/data URI images are not allowed. Upload an image file instead.')
  }
  if (!trimmed.startsWith('/') && !/^https?:\/\//i.test(trimmed)) {
    throw new Error('Cover image must be a valid upload path or HTTP(S) URL.')
  }
  return true
}

export const createEventValidator = [
  body('title')
    .isString()
    .trim()
    .isLength({ min: 3, max: 160 })
    .withMessage('Event title must be between 3 and 160 characters.'),
  body('description')
    .isString()
    .trim()
    .isLength({ min: 10, max: 4000 })
    .withMessage('Description must be at least 10 characters.'),
  body('category')
    .isString()
    .trim()
    .isIn(EVENT_CATEGORIES)
    .withMessage(`Category must be one of: ${EVENT_CATEGORIES.join(', ')}.`),
  body('venue')
    .isString()
    .trim()
    .isLength({ min: 2, max: 200 })
    .withMessage('Venue is required and must be between 2 and 200 characters.'),
  body('city')
    .isString()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('City is required and must be between 2 and 100 characters.'),
  body('address')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 300 })
    .withMessage('Address cannot exceed 300 characters.'),
  body('eventDate')
    .notEmpty()
    .withMessage('Event date is required.')
    .custom(isValidEventDate),
  body('startTime')
    .custom((value, { req }) => {
      const candidate =
        (typeof value === 'string' && value.trim()) ||
        (typeof req.body?.eventTime === 'string' && req.body.eventTime.trim()) ||
        ''
      if (!candidate) {
        throw new Error('Event time (startTime or eventTime) is required.')
      }
      if (candidate.length > 40) {
        throw new Error('Event time is too long.')
      }
      return true
    }),
  body('endTime')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 40 })
    .withMessage('End time is too long.'),
  body('ticketPrice')
    .notEmpty()
    .withMessage('Ticket price is required.')
    .isFloat({ min: 0 })
    .withMessage('Ticket price cannot be negative.'),
  body('totalSeats')
    .notEmpty()
    .withMessage('Total seats is required.')
    .isInt({ min: 1, max: 100000 })
    .withMessage('Total seats must be a whole number greater than zero (1 to 100,000).'),
  body('availableSeats')
    .optional({ values: 'falsy' })
    .isInt({ min: 0, max: 100000 })
    .withMessage('Available seats must be a non-negative whole number.')
    .custom((value, { req }) => {
      const total = Number(req.body?.totalSeats)
      const avail = Number(value)
      if (!Number.isNaN(total) && avail > total) {
        throw new Error('Available seats cannot exceed total seats.')
      }
      return true
    }),
  body('coverImage').optional().custom(isSafeCoverImageString),
  body('status')
    .optional()
    .isIn(['draft', 'published', 'cancelled', 'completed'])
    .withMessage('Invalid event status.'),
]

export const updateEventValidator = [
  body('title')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 3, max: 160 })
    .withMessage('Event title must be between 3 and 160 characters.'),
  body('description')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 10, max: 4000 })
    .withMessage('Description must be at least 10 characters.'),
  body('category')
    .optional()
    .isString()
    .trim()
    .isIn(EVENT_CATEGORIES)
    .withMessage(`Category must be one of: ${EVENT_CATEGORIES.join(', ')}.`),
  body('venue')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 2, max: 200 })
    .withMessage('Venue must be between 2 and 200 characters.'),
  body('city')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('City must be between 2 and 100 characters.'),
  body('address')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 300 })
    .withMessage('Address cannot exceed 300 characters.'),
  body('eventDate')
    .optional()
    .custom((value) => {
      const parsed = new Date(value)
      if (Number.isNaN(parsed.getTime())) {
        throw new Error('Please provide a valid event date.')
      }
      return true
    }),
  body('startTime')
    .optional()
    .isString()
    .trim()
    .notEmpty()
    .withMessage('Event time cannot be empty.'),
  body('eventTime')
    .optional()
    .isString()
    .trim()
    .notEmpty()
    .withMessage('Event time cannot be empty.'),
  body('endTime')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 40 })
    .withMessage('End time is too long.'),
  body('ticketPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Ticket price cannot be negative.'),
  body('totalSeats')
    .optional()
    .isInt({ min: 1, max: 100000 })
    .withMessage('Total seats must be a whole number greater than zero (1 to 100,000).'),
  body('availableSeats')
    .optional()
    .isInt({ min: 0, max: 100000 })
    .withMessage('Available seats must be a non-negative whole number.')
    .custom((value, { req }) => {
      if (req.body?.totalSeats !== undefined) {
        const total = Number(req.body.totalSeats)
        const avail = Number(value)
        if (!Number.isNaN(total) && avail > total) {
          throw new Error('Available seats cannot exceed total seats.')
        }
      }
      return true
    }),
  body('coverImage').optional().custom(isSafeCoverImageString),
  body('status')
    .optional()
    .isIn(['draft', 'published', 'cancelled', 'completed'])
    .withMessage('Invalid event status.'),
]
