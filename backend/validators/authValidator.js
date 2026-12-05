import { body, param } from 'express-validator'

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,128}$/
const STRONG_PASSWORD_MSG =
  'Password must be at least 8 characters and include uppercase, lowercase, and a number.'

export const registerValidator = [
  body('name')
    .isString()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters.'),
  body('email')
    .isString()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail(),
  body('password')
    .isString()
    .matches(STRONG_PASSWORD_REGEX)
    .withMessage(STRONG_PASSWORD_MSG),
  body('phone')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 30 })
    .withMessage('Phone number cannot exceed 30 characters.'),
]

export const loginValidator = [
  body('email')
    .isString()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail(),
  body('password')
    .isString()
    .notEmpty()
    .withMessage('Password is required.'),
]

export const updateProfileValidator = [
  body('name')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters.'),
  body('email')
    .optional()
    .isString()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail(),
  body('phone')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 30 })
    .withMessage('Phone number cannot exceed 30 characters.'),
]

export const changePasswordValidator = [
  body('currentPassword')
    .isString()
    .notEmpty()
    .withMessage('Current password is required.'),
  body('newPassword')
    .isString()
    .matches(STRONG_PASSWORD_REGEX)
    .withMessage(STRONG_PASSWORD_MSG),
]

export const forgotPasswordValidator = [
  body('email')
    .isString()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail(),
]

export const resetPasswordParamValidator = [
  param('token')
    .isString()
    .trim()
    .isLength({ min: 16, max: 256 })
    .withMessage('A valid reset token is required.'),
  body('newPassword')
    .optional()
    .isString()
    .matches(STRONG_PASSWORD_REGEX)
    .withMessage(STRONG_PASSWORD_MSG),
  body('password')
    .optional()
    .isString()
    .matches(STRONG_PASSWORD_REGEX)
    .withMessage(STRONG_PASSWORD_MSG),
  body().custom((value) => {
    if (!value?.newPassword && !value?.password) {
      throw new Error('New password is required.')
    }
    return true
  }),
]

export const resetPasswordValidator = [
  body('token')
    .isString()
    .trim()
    .isLength({ min: 16, max: 256 })
    .withMessage('A valid reset token is required.'),
  body('newPassword')
    .optional()
    .isString()
    .matches(STRONG_PASSWORD_REGEX)
    .withMessage(STRONG_PASSWORD_MSG),
  body('password')
    .optional()
    .isString()
    .matches(STRONG_PASSWORD_REGEX)
    .withMessage(STRONG_PASSWORD_MSG),
  body().custom((value) => {
    if (!value?.newPassword && !value?.password) {
      throw new Error('New password is required.')
    }
    return true
  }),
]
