import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex')
export const AUTH_COOKIE_NAME = 'eventify_token'

export function getJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim()
  if (configured) return configured
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable is required in production.')
  }
  return EPHEMERAL_FALLBACK_SECRET
}

export function generateToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
    },
    getJwtSecret(),
    {
      expiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
    }
  )
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret())
}

function isHttpsRequest(req) {
  const forwardedProto = req?.headers?.['x-forwarded-proto']
  if (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https') {
    return true
  }
  return Boolean(req?.secure) || process.env.NODE_ENV === 'production'
}

export function setAuthCookie(req, res, token) {
  const maxAgeSeconds = 7 * 24 * 60 * 60
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
    )
  } else {
    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
      maxAge: maxAgeSeconds * 1000,
    })
  }
}

export function clearAuthCookie(req, res) {
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${AUTH_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    )
  } else {
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    })
  }
}
