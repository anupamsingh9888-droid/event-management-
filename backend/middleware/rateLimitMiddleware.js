import { ApiError } from '../utils/ApiResponse.js'

export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 15,
  message = 'Too many requests from this IP. Please try again later.',
  keyPrefix = 'rl',
} = {}) {
  const hits = new Map()

  const cleanup = setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key)
      }
    }
  }, Math.min(windowMs, 60 * 1000))

  if (typeof cleanup.unref === 'function') {
    cleanup.unref()
  }

  return function rateLimitMiddleware(req, res, next) {
    if (process.env.DISABLE_RATE_LIMIT === 'true') {
      return next()
    }

    const ip = req.ip || req.socket?.remoteAddress || 'unknown'
    const key = `${keyPrefix}:${ip}`
    const now = Date.now()

    let entry = hits.get(key)
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs }
      hits.set(key, entry)
    }

    entry.count += 1
    const remaining = Math.max(0, max - entry.count)
    const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000))

    res.setHeader('RateLimit-Limit', String(max))
    res.setHeader('RateLimit-Remaining', String(remaining))
    res.setHeader('RateLimit-Reset', String(resetSeconds))

    if (entry.count > max) {
      res.setHeader('Retry-After', String(resetSeconds))
      return next(new ApiError(429, message))
    }

    return next()
  }
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyPrefix: 'auth-login',
  message: 'Too many login attempts. Please wait 15 minutes before trying again.',
})

export const registerRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'auth-register',
  message: 'Too many registration attempts. Please try again later.',
})

export const forgotPasswordRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyPrefix: 'auth-forgot',
  message: 'Too many password reset requests. Please try again later.',
})
