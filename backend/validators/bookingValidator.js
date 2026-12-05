import { body } from 'express-validator'

export const createBookingValidator = [
  body('eventId')
    .isMongoId()
    .withMessage('A valid event ID is required.'),
  body('quantity')
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage('Ticket quantity must be between 1 and 20.'),
  body('ticketTier')
    .optional()
    .isIn(['General admission', 'VIP'])
    .withMessage('Ticket tier must be General admission or VIP.'),
  body('couponCode')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ min: 3, max: 32 })
    .withMessage('Coupon code must be between 3 and 32 characters.'),
]

export const validateCouponValidator = [
  body('code')
    .isString()
    .trim()
    .isLength({ min: 3, max: 32 })
    .withMessage('Coupon code is required.'),
  body('eventId')
    .isMongoId()
    .withMessage('A valid event ID is required.'),
  body('quantity')
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage('Quantity must be between 1 and 20.'),
  body('ticketTier')
    .optional()
    .isIn(['General admission', 'VIP'])
    .withMessage('Invalid ticket tier.'),
]

export const couponManageValidator = [
  body('code')
    .isString()
    .trim()
    .isLength({ min: 3, max: 32 })
    .matches(/^[A-Za-z0-9_-]+$/)
    .withMessage('Coupon code must be 3–32 alphanumeric characters (hyphens/underscores allowed).'),
  body('discountType')
    .isIn(['percentage', 'fixed'])
    .withMessage('Discount type must be percentage or fixed.'),
  body('discountValue')
    .isFloat({ min: 1 })
    .withMessage('Discount value must be greater than 0.')
    .custom((val, { req }) => {
      if (req.body.discountType === 'percentage' && Number(val) > 100) {
        throw new Error('Percentage discount cannot exceed 100%.')
      }
      return true
    }),
  body('maxDiscount')
    .optional({ values: 'falsy' })
    .isFloat({ min: 0 })
    .withMessage('Max discount must be a non-negative number.'),
  body('minimumAmount')
    .optional({ values: 'falsy' })
    .isFloat({ min: 0 })
    .withMessage('Minimum amount must be a non-negative number.'),
  body('minimumOrderAmount')
    .optional({ values: 'falsy' })
    .isFloat({ min: 0 })
    .withMessage('Minimum order amount must be a non-negative number.'),
  body('usageLimit')
    .isInt({ min: 1 })
    .withMessage('Usage limit must be at least 1.'),
  body('expiryDate')
    .notEmpty()
    .withMessage('Expiry date is required.')
    .isISO8601()
    .withMessage('Please provide a valid expiry date.'),
  body('applicableEvent')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Applicable event must be a valid event ID.'),
]

export const reviewValidator = [
  body('rating')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be a whole number between 1 and 5.'),
  body('comment')
    .isString()
    .trim()
    .isLength({ min: 3, max: 1500 })
    .withMessage('Review comment must be between 3 and 1500 characters.'),
]
