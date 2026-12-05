import multer from 'multer'
import { ApiError } from '../utils/ApiResponse.js'

export function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`))
}

export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500
  let message = err.message || 'Internal server error'
  let errors = Array.isArray(err.errors) ? err.errors : []

  if (err instanceof multer.MulterError) {
    statusCode = 400
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'Uploaded file is too large. Maximum allowed size is 5 MB.'
    } else {
      message = `File upload error: ${err.message}`
    }
  } else if (err.name === 'CastError') {
    statusCode = 400
    message = `Invalid identifier format for field "${err.path}".`
  } else if (err.name === 'ValidationError') {
    statusCode = 400
    const validationErrors = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }))
    message = validationErrors[0]?.message || 'Validation failed'
    errors = validationErrors
  } else if (err.code === 11000) {
    statusCode = 409
    const dupFields = Object.keys(err.keyPattern || err.keyValue || {})
    message = dupFields.length
      ? `A record with this ${dupFields.join(', ')} already exists.`
      : 'Duplicate record already exists.'
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401
    message = 'Invalid or expired authentication token.'
  }

  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[Eventify API Error]', err.message)
  }

  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    errors: errors.length ? errors : undefined,
  })
}
