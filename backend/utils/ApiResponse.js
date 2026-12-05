export class ApiError extends Error {
  constructor(statusCode, message, errors = []) {
    super(message)
    this.statusCode = statusCode
    this.errors = errors
    this.isOperational = true
    Error.captureStackTrace(this, this.constructor)
  }
}

export class ApiResponse {
  constructor(statusCode, data = null, message = 'Success') {
    this.success = statusCode < 400
    this.statusCode = statusCode
    this.message = message
    this.data = data
  }
}

export function sendSuccess(res, statusCode = 200, data = null, message = 'Success') {
  return res.status(statusCode).json(new ApiResponse(statusCode, data, message))
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}
