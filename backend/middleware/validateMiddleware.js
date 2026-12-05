import { validationResult } from 'express-validator'
import { ApiError } from '../utils/ApiResponse.js'
import { cleanupUploadedRequestFile } from './uploadMiddleware.js'

export function validateRequest(req, _res, next) {
  const result = validationResult(req)
  if (!result.isEmpty()) {
    cleanupUploadedRequestFile(req)
    const formatted = result.array().map((err) => ({
      field: err.path || err.param || 'body',
      message: err.msg,
    }))
    return next(new ApiError(400, formatted[0]?.message || 'Validation failed', formatted))
  }
  return next()
}
