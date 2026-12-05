import User from '../models/User.js'
import { ApiError, asyncHandler } from '../utils/ApiResponse.js'
import { AUTH_COOKIE_NAME, verifyToken } from '../utils/generateToken.js'

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function extractToken(req) {
  const authHeader = req.headers.authorization
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return { token: authHeader.slice(7).trim(), source: 'header' }
  }
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME]
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), source: 'cookie' }
  }
  return { token: null, source: null }
}

function verifyCookieCsrf(req) {
  if (!STATE_CHANGING_METHODS.has(req.method)) return true

  // Custom request header cannot be forged cross-origin without explicit CORS preflight approval
  const requestedWith = req.headers['x-requested-with']
  if (typeof requestedWith === 'string' && requestedWith.trim().length > 0) {
    return true
  }

  const origin = req.headers.origin
  const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim()
  if (origin && expectedHost) {
    try {
      const originHost = new URL(origin).host
      if (originHost === expectedHost) return true
    } catch {
      return false
    }
  }
  return false
}

export const protect = asyncHandler(async (req, _res, next) => {
  const { token, source } = extractToken(req)

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please log in to continue.')
  }

  if (source === 'cookie' && !verifyCookieCsrf(req)) {
    throw new ApiError(403, 'Cross-origin state-changing request rejected.')
  }

  let decoded
  try {
    decoded = verifyToken(token)
  } catch {
    throw new ApiError(401, 'Invalid or expired authentication token.')
  }

  const user = await User.findById(decoded.sub)
  if (!user) {
    throw new ApiError(401, 'User account no longer exists.')
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account has been deactivated. Contact an administrator.')
  }

  req.user = user
  next()
})

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const { token } = extractToken(req)
  if (!token) return next()

  try {
    const decoded = verifyToken(token)
    const user = await User.findById(decoded.sub)
    if (user && user.isActive) {
      req.user = user
    }
  } catch {
    // Ignore invalid optional tokens on public endpoints
  }
  next()
})
